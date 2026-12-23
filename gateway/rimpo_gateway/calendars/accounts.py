"""A person's own Google or Outlook calendar: signing in, and the tokens that come of it.

Only the person's refresh token is kept, sealed. Whoever starts a sign-in gets a link, and a
link can be sent to somebody else. So the page after the sign-in shows a code, and the calendar
is connected only when the person who started types it in the app: a stranger's calendar never
ends up in the account of whoever sent the link."""

import asyncio
import os
import secrets
import time
from base64 import b64decode, b64encode, urlsafe_b64encode
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from typing import Literal
from urllib.parse import urlencode, urlsplit

import httpx
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from pydantic import BaseModel
from pymongo import ReturnDocument

from ..integrations import read_secret

Service = Literal["google", "outlook"]
CALLBACK = "/v1/workspace/calendars/callback"
SIGN_IN_FOR = timedelta(minutes=10)
MAX_ATTEMPTS = 5
# Without letters and digits that look alike.
CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 8


class CalendarError(Exception):
    def __init__(self, status: int, problem: str):
        super().__init__(problem)
        self.status = status
        self.problem = problem


class Unavailable(CalendarError):
    def __init__(self):
        super().__init__(502, "calendar service unavailable")


class SignInAgain(CalendarError):
    def __init__(self):
        super().__init__(409, "sign in again")


@dataclass(frozen=True)
class Client:
    """The application the operator registered with Google or Microsoft."""

    service: Service
    client_id: str
    client_secret: str = field(repr=False)
    authorize: str
    token: str
    # What is asked for, and what must have been granted: a person can untick a permission.
    scope: str
    needed: str
    extra: dict[str, str]


def google(client_id: str, client_secret: str) -> Client:
    events = "https://www.googleapis.com/auth/calendar.events.readonly"
    return Client(
        "google",
        client_id,
        client_secret,
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://oauth2.googleapis.com/token",
        events,
        events,
        # A refresh token comes only with these two.
        {"access_type": "offline", "prompt": "consent"},
    )


def outlook(client_id: str, client_secret: str, tenant: str) -> Client:
    if not tenant or not all(
        c.isascii() and (c.isalnum() or c in ".-") for c in tenant
    ):
        raise ValueError("invalid RIMPO_OUTLOOK_TENANT")
    base = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0"
    return Client(
        "outlook",
        client_id,
        client_secret,
        f"{base}/authorize",
        f"{base}/token",
        # Without the text, the attachments or the extensions of an event.
        "offline_access https://graph.microsoft.com/Calendars.ReadBasic",
        "calendars.readbasic",
        {"prompt": "select_account"},
    )


class Vault:
    """Seals tokens for MongoDB with a key that is only in a file."""

    def __init__(self, key: str):
        if len(key) < 32:
            raise ValueError("the calendar key must have at least 32 characters")
        derived = HKDF(SHA256(), 32, None, b"rimpo calendar tokens v1").derive(
            key.encode()
        )
        self.cipher = AESGCM(derived)

    def seal(self, owner: str, secret: str) -> str:
        nonce = secrets.token_bytes(12)
        # Bound to its owner, so that a copy in another person's record doesn't open.
        sealed = self.cipher.encrypt(nonce, secret.encode(), owner.encode())
        return b64encode(nonce + sealed).decode()

    def open(self, owner: str, sealed: str) -> str | None:
        data = b64decode(sealed)
        try:
            return self.cipher.decrypt(data[:12], data[12:], owner.encode()).decode()
        except InvalidTag:
            return None


@dataclass(frozen=True)
class CalendarSettings:
    base: str
    vault: Vault
    clients: dict[Service, Client]

    @property
    def redirect(self) -> str:
        return f"{self.base}{CALLBACK}"

    @classmethod
    def from_env(cls) -> "CalendarSettings | None":
        base = os.environ.get("RIMPO_CALENDAR_URL", "").rstrip("/")
        key_file = os.environ.get("RIMPO_CALENDAR_KEY_FILE")
        clients: dict[Service, Client] = {}
        for service, name in (("google", "GOOGLE"), ("outlook", "OUTLOOK")):
            client_id = os.environ.get(f"RIMPO_{name}_CLIENT_ID")
            secret_file = os.environ.get(f"RIMPO_{name}_CLIENT_SECRET_FILE")
            if not client_id and not secret_file:
                continue
            if not client_id or not secret_file:
                raise ValueError(
                    f"RIMPO_{name}_CLIENT_ID and RIMPO_{name}_CLIENT_SECRET_FILE go together"
                )
            secret = read_secret(Path(secret_file))
            clients[service] = (
                google(client_id, secret)
                if service == "google"
                else outlook(
                    client_id,
                    secret,
                    os.environ.get("RIMPO_OUTLOOK_TENANT") or "common",
                )
            )
        if not base and not key_file and not clients:
            return None
        if not base or not key_file or not clients:
            raise ValueError(
                "calendars need RIMPO_CALENDAR_URL, RIMPO_CALENDAR_KEY_FILE and the client "
                "of Google or Outlook"
            )
        parts = urlsplit(base)
        local = parts.hostname in {"127.0.0.1", "localhost", "::1"}
        if (
            not (parts.scheme == "https" or (parts.scheme == "http" and local))
            or not parts.hostname
            or parts.username
            or parts.password
            or parts.query
            or parts.fragment
        ):
            raise ValueError("RIMPO_CALENDAR_URL must be a public HTTPS address")
        return cls(base, Vault(read_secret(Path(key_file))), clients)


class CalendarRecords:
    def __init__(self, database):
        self.accounts = database.calendar_accounts
        self.sign_ins = database.calendar_sign_ins

    async def initialize(self):
        await self.sign_ins.create_index("expires_at", expireAfterSeconds=0)
        await self.sign_ins.create_index([("identity", 1), ("service", 1)])


class Connected(BaseModel):
    service: Service
    connected: bool
    # The person changed a password, took the access back, or it expired.
    sign_in_again: bool = False


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


class CalendarAccounts:
    def __init__(
        self,
        records: CalendarRecords,
        settings: CalendarSettings | None,
        http: httpx.AsyncClient,
    ):
        self.records = records
        self.settings = settings
        self.http = http
        # Access tokens are only here, with the time they stop being used.
        self.tokens: dict[str, tuple[str, float]] = {}
        self.locks: dict[str, asyncio.Lock] = {}

    def client(self, service: Service) -> tuple[CalendarSettings, Client]:
        if self.settings is None or service not in self.settings.clients:
            raise CalendarError(404, "calendar not available")
        return self.settings, self.settings.clients[service]

    async def list(self, identity: str) -> list[Connected]:
        if self.settings is None:
            return []
        found = {
            item["service"]: item
            async for item in self.records.accounts.find({"identity": identity})
        }
        return [
            Connected(
                service=service,
                connected=service in found,
                sign_in_again=service in found and not found[service]["sealed"],
            )
            for service in self.settings.clients
        ]

    # --- Signing in

    async def start(self, identity: str, service: Service, language: str) -> str:
        """The address of the sign-in, for the person's browser."""
        settings, client = self.client(service)
        state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(48)
        await self.records.sign_ins.delete_many(
            {"identity": identity, "service": service}
        )
        await self.records.sign_ins.insert_one(
            {
                "_id": digest(state),
                "identity": identity,
                "service": service,
                "language": language,
                "verifier": settings.vault.seal(identity, verifier),
                "expires_at": datetime.now(UTC) + SIGN_IN_FOR,
            }
        )
        challenge = urlsafe_b64encode(sha256(verifier.encode()).digest()).rstrip(b"=")
        query = {
            "client_id": client.client_id,
            "redirect_uri": settings.redirect,
            "response_type": "code",
            "scope": client.scope,
            "state": state,
            "code_challenge": challenge.decode(),
            "code_challenge_method": "S256",
            **client.extra,
        }
        return f"{client.authorize}?{urlencode(query)}"

    async def returned(self, state: str, code: str | None) -> dict:
        """After the sign-in: the record of it, with the `code` to show, or None in it."""
        sign_in = await self.records.sign_ins.find_one_and_update(
            {
                "_id": digest(state),
                "verifier": {"$ne": None},
                "expires_at": {"$gt": datetime.now(UTC)},
            },
            # Once.
            {"$set": {"verifier": None}},
        )
        if sign_in is None or self.settings is None:
            raise CalendarError(404, "sign-in not found")
        sign_in["code"] = None
        verifier = self.settings.vault.open(sign_in["identity"], sign_in["verifier"])
        if code is None or verifier is None:
            return sign_in
        _, client = self.client(sign_in["service"])
        try:
            granted = await self.ask(
                client,
                grant_type="authorization_code",
                code=code,
                redirect_uri=self.settings.redirect,
                code_verifier=verifier,
            )
        except CalendarError:
            return sign_in
        refresh = granted.get("refresh_token")
        if (
            not isinstance(refresh, str)
            or client.needed not in str(granted.get("scope", "")).lower()
        ):
            return sign_in
        shown = "".join(secrets.choice(CODE_LETTERS) for _ in range(CODE_LENGTH))
        await self.records.sign_ins.update_one(
            {"_id": sign_in["_id"]},
            {
                "$set": {
                    "code": digest(shown),
                    "attempts": 0,
                    "sealed": self.settings.vault.seal(sign_in["identity"], refresh),
                }
            },
        )
        return {**sign_in, "code": shown}

    async def finish(self, identity: str, service: Service, code: str):
        """Connect, for the person who started and knows the code."""
        self.client(service)
        sign_in = await self.records.sign_ins.find_one_and_update(
            {
                "identity": identity,
                "service": service,
                "code": {"$type": "string"},
                "attempts": {"$lt": MAX_ATTEMPTS},
                "expires_at": {"$gt": datetime.now(UTC)},
            },
            {"$inc": {"attempts": 1}},
            return_document=ReturnDocument.AFTER,
        )
        typed = "".join(code.upper().replace("-", " ").split())
        if sign_in is None or not secrets.compare_digest(
            sign_in["code"], digest(typed)
        ):
            raise CalendarError(422, "wrong or expired code")
        account = f"{service} {identity}"
        async with self.lock(account):
            self.tokens.pop(account, None)
            await self.records.accounts.replace_one(
                {"_id": account},
                {
                    "identity": identity,
                    "service": service,
                    "sealed": sign_in["sealed"],
                    "connected_at": datetime.now(UTC),
                },
                upsert=True,
            )
        await self.records.sign_ins.delete_one({"_id": sign_in["_id"]})

    async def disconnect(self, identity: str, service: Service) -> bool:
        """Forget the calendar. Whether the service was also told, which only Google can be."""
        account = f"{service} {identity}"
        await self.records.sign_ins.delete_many(
            {"identity": identity, "service": service}
        )
        async with self.lock(account):
            self.tokens.pop(account, None)
            found = await self.records.accounts.find_one_and_delete({"_id": account})
        if service != "google" or not found or not found["sealed"] or not self.settings:
            return False
        token = self.settings.vault.open(identity, found["sealed"])
        if token is None:
            return False
        try:
            answer = await self.http.post(
                "https://oauth2.googleapis.com/revoke", data={"token": token}
            )
        except httpx.HTTPError:
            return False
        return answer.status_code == 200

    # --- Tokens

    def lock(self, account: str) -> asyncio.Lock:
        return self.locks.setdefault(account, asyncio.Lock())

    async def ask(self, client: Client, **data: str) -> dict:
        """A request to the token address. Its errors can repeat a token, so none is kept."""
        try:
            answer = await self.http.post(
                client.token,
                data={
                    "client_id": client.client_id,
                    "client_secret": client.client_secret,
                    **data,
                },
            )
            body = answer.json()
        except (httpx.HTTPError, ValueError):
            raise Unavailable from None
        if not isinstance(body, dict):
            raise Unavailable
        if answer.status_code in (400, 401) and body.get("error") in (
            "invalid_grant",
            "interaction_required",
            "consent_required",
        ):
            raise SignInAgain
        if answer.status_code != 200 or not isinstance(body.get("access_token"), str):
            raise Unavailable
        return body

    async def access_token(self, identity: str, service: Service) -> str:
        settings, client = self.client(service)
        account = f"{service} {identity}"
        # One at a time: Microsoft gives a new refresh token on every use.
        async with self.lock(account):
            token, until = self.tokens.get(account, ("", 0.0))
            if time.monotonic() < until:
                return token
            found = await self.records.accounts.find_one({"_id": account})
            if found is None:
                raise CalendarError(404, "calendar not connected")
            refresh = (
                settings.vault.open(identity, found["sealed"])
                if found["sealed"]
                else None
            )
            if refresh is None:
                raise SignInAgain
            try:
                granted = await self.ask(
                    client, grant_type="refresh_token", refresh_token=refresh
                )
            except SignInAgain:
                await self.forget_token(account)
                raise
            fresh = granted.get("refresh_token")
            if isinstance(fresh, str) and fresh != refresh:
                await self.records.accounts.update_one(
                    {"_id": account},
                    {"$set": {"sealed": settings.vault.seal(identity, fresh)}},
                )
            lasts = granted.get("expires_in")
            lasts = lasts if isinstance(lasts, int) else 0
            self.tokens[account] = (
                granted["access_token"],
                time.monotonic() + min(lasts, 3600) - 60,
            )
            return granted["access_token"]

    async def forget_token(self, account: str):
        self.tokens.pop(account, None)
        await self.records.accounts.update_one(
            {"_id": account}, {"$set": {"sealed": ""}}
        )

    async def refused(self, identity: str, service: Service):
        """The calendar didn't take the access token: get another one next time."""
        self.tokens.pop(f"{service} {identity}", None)

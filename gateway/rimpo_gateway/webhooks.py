"""Webhooks: addresses where an outside service sends signed events for one room.

The signature is the one of Standard Webhooks (https://www.standardwebhooks.com), version
`v1`. Nothing here ever opens an address that an event names. See WEBHOOKS.md."""

import hmac
import logging
import os
import re
import secrets
import time
from base64 import b64decode, b64encode
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from typing import TYPE_CHECKING, Annotated, Literal
from urllib.parse import urlsplit

import httpx
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .events import Event, event_content, event_prompt, one_line
from .integrations import Matrix, read_secret
from .models import MAX_QUEUE_AGE, Agent, AgentId, RoomId

if TYPE_CHECKING:
    from .worker import Worker

log = logging.getLogger(__name__)

# Room for every field at its limit, also when each character is written as an escape.
MAX_BODY = 32 * 1024
# How far a delivery's time may be from now, either way.
TOLERANCE = 300
# How long the secret before a rotation still works, when that is asked for.
OVERLAP = timedelta(hours=1)
PER_MINUTE = 30
MAX_WEBHOOKS = 100
MAX_SIGNATURES = 10
# Longer than services keep trying to deliver the same event.
REMEMBER_FOR = timedelta(days=7)
# Longer than one delivery can take. After that the process that had it is gone.
ABANDONED_AFTER = timedelta(minutes=2)
SECRET_PREFIX = "whsec_"

WEBHOOK_ID = re.compile(r"[0-9a-f]{32}")
# Without a full stop, which separates the signed parts.
MESSAGE_ID = re.compile(r"[!-\-/-~]{1,255}")
TIMESTAMP = re.compile(r"[0-9]{1,11}")

# Why a webhook can't be used now. Administrators see it, and the sender doesn't.
Problem = Literal[
    "agent_off",
    "agent_account",
    "room_not_joined",
    "room_encrypted",
    "room_not_allowed",
    "provider_unavailable",
    "send_refused",
]


class NotAccepted(Exception):
    """The delivery proves nothing. Never says more, not even whether the webhook exists."""


class Refused(Exception):
    """The webhook is fine, and its room or agent isn't."""

    def __init__(self, problem: Problem):
        super().__init__(problem)
        self.problem: Problem = problem


class TooMany(Exception):
    pass


class Busy(Exception):
    """The same event is being delivered at this moment."""


class NewWebhook(BaseModel):
    """What an administrator decides. None of it changes later."""

    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, AfterValidator(one_line), Field(max_length=60)]
    room_id: RoomId
    # Posts from its own account, whether it is a card or an answer.
    agent_id: AgentId
    does: Literal["post", "start", "post_and_start"] = "post"
    # What the agent should do with an event. Trusted, unlike the event.
    instructions: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def check_instructions(self):
        if self.starts != bool(self.instructions.strip()):
            raise ValueError("instructions are for webhooks that start the agent")
        return self

    @property
    def posts(self) -> bool:
        return self.does != "start"

    @property
    def starts(self) -> bool:
        return self.does != "post"


class SealedSecret(BaseModel):
    sealed: str
    # Set when another secret took its place.
    expires_at: datetime | None = None

    @property
    def live(self) -> bool:
        return self.expires_at is None or self.expires_at > datetime.now(UTC)


class Webhook(NewWebhook):
    id: str
    created_at: datetime
    created_by: str
    revision: int = 1
    # The current one, and maybe the one before it.
    secrets: list[SealedSecret]
    last_event_at: datetime | None = None
    problem: Problem | None = None


class WebhookStatus(NewWebhook):
    id: str
    address: str
    created_at: datetime
    created_by: str
    # Until when the secret before the current one still works.
    previous_secret_until: datetime | None
    last_event_at: datetime | None
    # What kept the last event out of the room, if something did.
    problem: Problem | None
    # Whether the Gateway can still read the secret: not after its key file changed.
    secret_ready: bool


class WebhookWithSecret(WebhookStatus):
    """The only answers that have the secret: to creating a webhook and to rotating it."""

    secret: str


class Vault:
    """Seals secrets for MongoDB with a key that is only in a file."""

    def __init__(self, key: str):
        if len(key) < 32:
            raise ValueError("the webhook key must have at least 32 characters")
        derived = HKDF(SHA256(), 32, None, b"rimpo webhook secrets v1").derive(
            key.encode()
        )
        self.cipher = AESGCM(derived)

    def seal(self, webhook_id: str, secret: bytes) -> str:
        nonce = secrets.token_bytes(12)
        # Bound to its webhook, so that a copy in another record doesn't open.
        sealed = self.cipher.encrypt(nonce, secret, webhook_id.encode())
        return b64encode(nonce + sealed).decode()

    def open(self, webhook_id: str, sealed: str) -> bytes | None:
        data = b64decode(sealed)
        try:
            return self.cipher.decrypt(data[:12], data[12:], webhook_id.encode())
        except InvalidTag:
            return None


class WebhookRecords:
    def __init__(self, database):
        self.webhooks = database.webhooks
        self.deliveries = database.webhook_deliveries

    async def initialize(self):
        await self.deliveries.create_index(
            "created_at", expireAfterSeconds=int(REMEMBER_FOR.total_seconds())
        )

    @staticmethod
    def decode(data: dict) -> Webhook:
        return Webhook.model_validate({"id": data.pop("_id"), **data})

    async def add(self, webhook: Webhook):
        await self.webhooks.insert_one(
            {"_id": webhook.id, **webhook.model_dump(exclude={"id"})}
        )

    async def get(self, identifier: str) -> Webhook | None:
        data = await self.webhooks.find_one({"_id": identifier})
        return self.decode(data) if data else None

    async def all(self) -> list[Webhook]:
        return [
            self.decode(data) async for data in self.webhooks.find().sort("created_at")
        ]

    async def replace_secrets(
        self, webhook: Webhook, sealed: list[SealedSecret]
    ) -> Webhook | None:
        """None if someone else rotated or revoked it in the meantime."""
        data = await self.webhooks.find_one_and_update(
            {"_id": webhook.id, "revision": webhook.revision},
            {
                "$set": {"secrets": [item.model_dump() for item in sealed]},
                "$inc": {"revision": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
        return self.decode(data) if data else None

    async def delete(self, identifier: str) -> Webhook | None:
        data = await self.webhooks.find_one_and_delete({"_id": identifier})
        return self.decode(data) if data else None

    async def forget_agent(self, agent_id: str):
        await self.webhooks.delete_many({"agent_id": agent_id})

    async def note(self, identifier: str, problem: Problem | None):
        """What came of the last event."""
        changes: dict = {"problem": problem}
        if problem is None:
            changes["last_event_at"] = datetime.now(UTC)
        await self.webhooks.update_one({"_id": identifier}, {"$set": changes})

    async def claim(self, delivery: str) -> str | None:
        """Take a delivery, once. None if it was already carried out; Busy while another
        request has it."""
        now, attempt = datetime.now(UTC), secrets.token_hex(8)
        taken = {"status": "started", "started_at": now, "attempt": attempt}
        try:
            await self.deliveries.insert_one(
                {"_id": delivery, "created_at": now, **taken}
            )
            return attempt
        except DuplicateKeyError:
            pass
        abandoned = await self.deliveries.update_one(
            {
                "_id": delivery,
                "status": "started",
                "started_at": {"$lte": now - ABANDONED_AFTER},
            },
            {"$set": taken},
        )
        if abandoned.modified_count:
            return attempt
        if await self.deliveries.find_one({"_id": delivery, "status": "done"}):
            return None
        raise Busy

    async def done(self, delivery: str, attempt: str):
        await self.deliveries.update_one(
            {"_id": delivery, "attempt": attempt}, {"$set": {"status": "done"}}
        )

    async def release(self, delivery: str, attempt: str):
        """So that the service can try again."""
        await self.deliveries.delete_one({"_id": delivery, "attempt": attempt})


class WebhookSettings:
    def __init__(self, key: str, base: str):
        """`base` is where the Gateway is reached from outside."""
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
            raise ValueError("RIMPO_WEBHOOK_URL must be a public HTTPS address")
        self.base = base.rstrip("/")
        self.vault = Vault(key)

    @classmethod
    def from_env(cls) -> "WebhookSettings | None":
        key_file = os.environ.get("RIMPO_WEBHOOK_KEY_FILE")
        base = os.environ.get("RIMPO_WEBHOOK_URL")
        if not key_file and not base:
            return None
        if not key_file or not base:
            raise ValueError("RIMPO_WEBHOOK_KEY_FILE and RIMPO_WEBHOOK_URL go together")
        return cls(read_secret(Path(key_file)), base)


def signature(secret: bytes, message_id: str, timestamp: str, body: bytes) -> str:
    signed = f"{message_id}.{timestamp}.".encode() + body
    return f"v1,{b64encode(hmac.digest(secret, signed, 'sha256')).decode()}"


class Webhooks:
    def __init__(self, worker: "Worker", settings: WebhookSettings):
        self.worker = worker
        self.base = settings.base
        self.vault = settings.vault
        # Checked in place of a webhook that doesn't exist, to take as long.
        self.decoy = Webhook(
            id="0" * 32,
            name="none",
            room_id="!none",
            agent_id="none",
            created_at=datetime.now(UTC),
            created_by="",
            secrets=[self.sealed("0" * 32, secrets.token_bytes(32))],
        )

    @property
    def records(self) -> WebhookRecords:
        return self.worker.store.webhooks

    def sealed(self, webhook_id: str, secret: bytes) -> SealedSecret:
        return SealedSecret(sealed=self.vault.seal(webhook_id, secret))

    # Administration

    def status(self, webhook: Webhook) -> WebhookStatus:
        current, *previous = webhook.secrets
        return WebhookStatus(
            **webhook.model_dump(include=set(WebhookStatus.model_fields)),
            address=f"{self.base}/v1/hooks/{webhook.id}",
            previous_secret_until=next(
                (item.expires_at for item in previous if item.live), None
            ),
            secret_ready=self.vault.open(webhook.id, current.sealed) is not None,
        )

    def with_secret(self, webhook: Webhook, secret: bytes) -> WebhookWithSecret:
        return WebhookWithSecret(
            **self.status(webhook).model_dump(),
            secret=SECRET_PREFIX + b64encode(secret).decode(),
        )

    async def create(self, new: NewWebhook, created_by: str) -> WebhookWithSecret:
        identifier, secret = secrets.token_hex(16), secrets.token_bytes(32)
        webhook = Webhook(
            **new.model_dump(),
            id=identifier,
            created_at=datetime.now(UTC),
            created_by=created_by,
            secrets=[self.sealed(identifier, secret)],
        )
        await self.access(webhook)
        await self.records.add(webhook)
        return self.with_secret(webhook, secret)

    async def rotate(
        self, webhook: Webhook, keep_previous: bool
    ) -> WebhookWithSecret | None:
        secret = secrets.token_bytes(32)
        kept = []
        if keep_previous:
            # Only the one that was current: an older one doesn't get more time.
            until = datetime.now(UTC) + OVERLAP
            kept = [webhook.secrets[0].model_copy(update={"expires_at": until})]
        changed = await self.records.replace_secrets(
            webhook, [self.sealed(webhook.id, secret), *kept]
        )
        return self.with_secret(changed, secret) if changed else None

    # Deliveries

    async def authenticate(
        self, identifier: str, headers: Mapping[str, str], body: bytes
    ) -> tuple[Webhook, str]:
        """The webhook that signed this delivery, and the delivery's own ID."""
        found = (
            await self.records.get(identifier)
            if WEBHOOK_ID.fullmatch(identifier)
            else None
        )
        webhook = found or self.decoy
        message_id = headers.get("webhook-id", "")
        timestamp = headers.get("webhook-timestamp", "")
        given = headers.get("webhook-signature", "").split(" ")[:MAX_SIGNATURES]
        valid = False
        for item in webhook.secrets:
            secret = self.vault.open(webhook.id, item.sealed) if item.live else None
            if secret is None:
                continue
            expected = signature(secret, message_id, timestamp, body).encode()
            for candidate in given:
                valid |= hmac.compare_digest(expected, candidate.encode())
        reason = None
        if not valid:
            reason = "wrong signature"
        elif not MESSAGE_ID.fullmatch(message_id):
            reason = "invalid ID"
        elif (
            not TIMESTAMP.fullmatch(timestamp)
            or abs(time.time() - int(timestamp)) > TOLERANCE
        ):
            reason = "old or future timestamp"
        if found is None:
            raise NotAccepted
        if reason:
            # The answer doesn't say it, so whoever runs the Gateway has to find it here.
            log.warning("Delivery to webhook %s refused: %s", webhook.id, reason)
            raise NotAccepted
        return webhook, message_id

    async def count(self, webhook: Webhook):
        """Only deliveries that were signed count, so knowing the address is not enough
        to use up the limit."""
        key = (
            f"{self.worker.redis_prefix}:webhooks:{webhook.id}:{int(time.time() // 60)}"
        )
        async with self.worker.redis.pipeline() as pipeline:
            used, _ = await pipeline.incr(key).expire(key, 120).execute()
        if used > PER_MINUTE:
            raise TooMany

    async def receive(self, webhook: Webhook, message_id: str, event: Event) -> bool:
        """Carry out a signed event. False if that was already done."""
        delivery = sha256(f"{webhook.id}\0{message_id}".encode()).hexdigest()
        attempt = await self.records.claim(delivery)
        if attempt is None:
            return False
        try:
            agent, matrix = await self.access(webhook)
            if await self.records.get(webhook.id) is None:
                # Revoked since its signature was checked.
                raise NotAccepted
            event_id = None
            if webhook.posts:
                # A repeat under the same ID, after a failure, isn't posted twice.
                event_id = await self.post(matrix, webhook, f"event-{delivery}", event)
            if webhook.starts:
                await self.start(delivery, agent, webhook, event, event_id)
        except Refused as refusal:
            await self.records.release(delivery, attempt)
            await self.records.note(webhook.id, refusal.problem)
            raise
        except Exception:
            await self.records.release(delivery, attempt)
            raise
        await self.records.done(delivery, attempt)
        await self.records.note(webhook.id, None)
        return True

    @staticmethod
    async def post(
        matrix: Matrix, webhook: Webhook, transaction_id: str, event: Event
    ) -> str:
        try:
            return await matrix.send(
                webhook.room_id,
                "m.room.message",
                transaction_id,
                event_content(event, webhook.name),
            )
        except httpx.HTTPStatusError as error:
            if error.response.status_code == 403:
                raise Refused("send_refused") from None
            raise

    async def access(self, webhook: Webhook) -> tuple[Agent, Matrix]:
        """The agent that posts, if it may do that in the room at this moment."""
        agent = await self.worker.store.get_agent(webhook.agent_id)
        if agent is None or not agent.enabled:
            raise Refused("agent_off")
        if webhook.starts:
            policy = agent.rooms.get(webhook.room_id)
            if policy is None or policy.share_with_provider != agent.provider:
                raise Refused("room_not_allowed")
            if agent.provider not in self.worker.providers:
                raise Refused("provider_unavailable")
        try:
            matrix = self.worker.matrix(agent.id)
            identity = await matrix.whoami()
        except (OSError, ValueError):
            raise Refused("agent_account") from None
        except httpx.HTTPStatusError as error:
            if error.response.status_code in (401, 403):
                raise Refused("agent_account") from None
            raise
        if identity != agent.matrix_user_id:
            raise Refused("agent_account")
        if not await matrix.is_joined(webhook.room_id, agent.matrix_user_id):
            raise Refused("room_not_joined")
        # The event came in the clear and stays so in the queue. Once a room was seen
        # encrypted, a homeserver that says otherwise isn't believed.
        if await self.worker.room_encryption(matrix, webhook.room_id) is not None:
            raise Refused("room_encrypted")
        return agent, matrix

    # Runs

    async def start(
        self,
        delivery: str,
        agent: Agent,
        webhook: Webhook,
        event: Event,
        event_id: str | None,
    ):
        """Queue a run that nobody asked for: its sender is not a person."""
        now = datetime.now(UTC)
        try:
            await self.worker.store.jobs.insert_one(
                {
                    "_id": delivery,
                    "agent_id": agent.id,
                    "status": "queued",
                    "created_at": now,
                    "pending_until": now + MAX_QUEUE_AGE,
                    "room_id": webhook.room_id,
                    "sender": f"webhook:{webhook.id}",
                    "webhook": webhook.id,
                    "webhook_name": webhook.name,
                    "event_id": event_id,
                    "provider": agent.provider,
                    "prompt": event_prompt(event, webhook.name, webhook.instructions),
                }
            )
        except DuplicateKeyError:
            return
        await self.worker.announce_work()

    async def allows(self, agent: Agent, job: dict) -> bool:
        """Whether a run may go on, checked as often as one that a person asked for."""
        webhook = await self.records.get(job["webhook"])
        if (
            webhook is None
            or not webhook.starts
            or webhook.agent_id != agent.id
            or webhook.room_id != job["room_id"]
            or job["provider"] != agent.provider
        ):
            return False
        try:
            await self.access(webhook)
        except Refused:
            return False
        return True

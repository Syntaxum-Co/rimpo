"""A lasting Matrix device per agent, for rooms with end-to-end encryption.

The cryptography is matrix-sdk-crypto's, in a sidecar process that holds one agent's store
and never opens a connection. This module sends its requests to the homeserver and decides
whom to trust. See ENCRYPTED_ROOMS.md."""

import asyncio
import fcntl
import json
import logging
import os
import secrets
import shutil
from base64 import b64decode, b64encode
from hashlib import sha256
from pathlib import Path
from typing import Any
from urllib.parse import quote

from .encryption_storage import DeviceRecord, EncryptionRecords
from .integrations import Matrix, read_secret
from .models import Agent, DeviceTrust

log = logging.getLogger(__name__)

MEGOLM = "m.megolm.v1.aes-sha2"
SIDECAR = Path(__file__).parent.parent / "crypto" / "sidecar.mjs"
DATABASE = "matrix-sdk-crypto.sqlite3"
MAX_LINE = 64 * 1024 * 1024
SIDECAR_TIMEOUT = 30
# Wait before trying again a store that needs an operator.
RETRY_AFTER = 30
WEEK_MS = 7 * 24 * 60 * 60 * 1000

ENDPOINTS = {
    "KeysUpload": "/keys/upload",
    "KeysQuery": "/keys/query",
    "KeysClaim": "/keys/claim",
    "SignatureUpload": "/keys/signatures/upload",
}

# Anything else (unknown device, wrong sender, unverifiable origin) is never accepted.
ACCEPTED_SHIELDS = {
    "cross_signed": {"None"},
    "any": {"None", "UnsignedDevice"},
}


class EncryptionUnavailable(Exception):
    """The agent cannot use its device. `state` is what administrators are shown."""

    def __init__(self, state: str):
        super().__init__(state)
        self.state = state


class OperationFailed(Exception):
    """The library refused an operation. The process is still in order."""


class Unreadable(Exception):
    """No key for this message, at least not yet."""


class Untrusted(Exception):
    """The message opened, but its sender's device or identity is not accepted."""

    def __init__(self, event: dict):
        super().__init__("untrusted sender")
        self.event = event


FAILURES = (OperationFailed, OSError, ValueError, TimeoutError)


def room_settings(content: dict) -> dict:
    """The parts of m.room.encryption that matter here. A room admin wrote the rest."""
    names = {
        "algorithm": str,
        "rotation_period_ms": int,
        "rotation_period_msgs": int,
    }
    return {
        name: content[name]
        for name, kind in names.items()
        if isinstance(content.get(name), kind)
    }


def supported(settings: dict) -> bool:
    return settings.get("algorithm") == MEGOLM


def rotation(settings: dict, name: str, default: int) -> int:
    """The room may ask for fresh keys more often than the default, never less."""
    value = settings.get(name)
    if isinstance(value, int) and not isinstance(value, bool) and value > 0:
        return min(value, default)
    return default


class Sidecar:
    """One process holding one store. It ends when this end of the pipe closes."""

    def __init__(self, process: asyncio.subprocess.Process):
        self.process = process
        self.stopped = False

    @classmethod
    async def start(cls, node: str, lock: int) -> "Sidecar":
        process = await asyncio.create_subprocess_exec(
            node,
            str(SIDECAR),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env={},
            limit=MAX_LINE,
            umask=0o077,
            # The lock is held for as long as either process lives.
            pass_fds=(lock,),
        )
        return cls(process)

    async def call(self, op: str, **parameters) -> Any:
        stdin, stdout = self.process.stdin, self.process.stdout
        assert stdin and stdout
        try:
            async with asyncio.timeout(SIDECAR_TIMEOUT):
                stdin.write(json.dumps({"op": op, **parameters}).encode() + b"\n")
                await stdin.drain()
                answer = json.loads(await stdout.readline())
        except BaseException:
            # A late answer would be taken for the next one's.
            self.kill()
            raise
        if "ok" not in answer:
            raise OperationFailed(op)
        return answer["ok"]

    def kill(self):
        self.stopped = True
        if self.process.returncode is None:
            self.process.kill()

    async def close(self):
        self.stopped = True
        if self.process.returncode is None and self.process.stdin:
            self.process.stdin.close()
            try:
                async with asyncio.timeout(5):
                    await self.process.wait()
            except TimeoutError:
                self.kill()
        await self.process.wait()


class Device:
    """An agent's open device. One operation at a time, as the library requires."""

    def __init__(
        self,
        agent_id: str,
        matrix: Matrix,
        user_id: str,
        session: str,
        sidecar: Sidecar,
        records: EncryptionRecords,
    ):
        self.agent_id = agent_id
        self.matrix = matrix
        self.user_id = user_id
        self.session = session
        self.sidecar = sidecar
        self.records = records
        self.lock = asyncio.Lock()
        # Users whose devices were asked for since this process started. Changes that
        # happened while nobody was listening are caught by asking again.
        self.known: set[str] = set()

    @property
    def alive(self) -> bool:
        return not self.sidecar.stopped and self.sidecar.process.returncode is None

    async def call(self, op: str, **parameters) -> Any:
        try:
            return await self.sidecar.call(op, **parameters)
        except FAILURES:
            raise EncryptionUnavailable("crypto_failed") from None

    async def check_owner(self):
        """Stop if another Gateway has opened this device since."""
        if not await self.records.owns(self.agent_id, self.session):
            self.sidecar.kill()
            raise EncryptionUnavailable("in_use")

    async def post(self, path: str, body: dict, method: str = "POST") -> dict:
        response = await self.matrix.request(method, path, json=body)
        return response.raise_for_status().json()

    async def send(self, request: dict) -> dict:
        kind, body = request["type"], json.loads(request["body"])
        if kind == "ToDevice":
            event_type, transaction = (
                quote(request[name], safe="") for name in ("eventType", "txnId")
            )
            response = await self.post(
                f"/sendToDevice/{event_type}/{transaction}", body, "PUT"
            )
        else:
            # The library names this body's only field. The endpoint takes its value.
            if kind == "SignatureUpload":
                body = body["signed_keys"]
            response = await self.post(ENDPOINTS[kind], body)
        if kind == "KeysQuery":
            await self.pin_identities(response)
        if kind == "SignatureUpload" and response.get("failures"):
            raise EncryptionUnavailable("cross_signing_refused")
        await self.call("sent", id=request["id"], type=kind, response=response)
        return response

    async def pin_identities(self, response: dict):
        """Before the library sees the answer, so that it never trusts an identity this
        record has not."""
        for user_id, master in (response.get("master_keys") or {}).items():
            if user_id == self.user_id:
                continue
            for key in sorted((master.get("keys") or {}).values()):
                await self.records.see_identity(self.agent_id, user_id, key)

    async def flush(self):
        """Send what the library wants sent. An answer can lead to another request."""
        for _ in range(5):
            requests = [
                request
                for request in await self.call("requests")
                if request["type"] == "ToDevice" or request["type"] in ENDPOINTS
            ]
            if not requests:
                return
            for request in requests:
                await self.send(request)

    async def track(self, users: set[str]):
        fresh = sorted(users - self.known)
        if fresh:
            await self.call("track", users=fresh)
            response = await self.send(await self.call("query", users=fresh))
            unreachable = tuple(f":{name}" for name in response.get("failures") or {})
            self.known.update(user for user in fresh if not user.endswith(unreachable))
        await self.flush()

    async def receive(self, sync: dict):
        """Take in room keys and device changes. They are on disk when this returns."""
        lists = sync.get("device_lists") or {}
        left = lists.get("left") or []
        async with self.lock:
            await self.call(
                "sync",
                toDevice=(sync.get("to_device") or {}).get("events") or [],
                changed=lists.get("changed") or [],
                left=left,
                oneTimeKeys=sync.get("device_one_time_keys_count") or {},
                fallbackKeys=sync.get("device_unused_fallback_key_types") or [],
            )
            self.known.difference_update(left)
            await self.flush()

    async def read(self, room_id: str, event: dict, trust: DeviceTrust) -> dict:
        sender = event["sender"]
        async with self.lock:
            await self.track({sender})
            try:
                result = await self.sidecar.call("decrypt", room=room_id, event=event)
            except OperationFailed:
                raise Unreadable from None
            except FAILURES:
                raise EncryptionUnavailable("crypto_failed") from None
        # The device can be missing because its keys have not been fetched yet.
        if result["shield"] == "UnknownDevice":
            raise Unreadable
        if (
            result["shield"] not in ACCEPTED_SHIELDS[trust]
            or result["event"].get("sender") != sender
            or sender in await self.records.changed_identities(self.agent_id)
        ):
            raise Untrusted(result["event"])
        return result["event"]

    async def encrypt(
        self,
        room_id: str,
        event_type: str,
        content: dict,
        members: set[str],
        settings: dict,
        trust: DeviceTrust,
    ) -> dict:
        """Give the room's current members the key, then encrypt. Raises rather than
        returning anything that could be sent in the clear."""
        if not supported(settings):
            raise EncryptionUnavailable("unsupported_algorithm")
        async with self.lock:
            await self.check_owner()
            await self.track(members)
            changed = await self.records.changed_identities(self.agent_id)
            recipients = sorted(members - changed.keys())
            if claim := await self.call("claim", users=recipients):
                await self.send(claim)
            for request in await self.call(
                "share",
                room=room_id,
                users=recipients,
                devices=trust,
                rotationMs=rotation(settings, "rotation_period_ms", WEEK_MS),
                rotationMessages=rotation(settings, "rotation_period_msgs", 100),
            ):
                await self.send(request)
            encrypted = await self.call(
                "encrypt", room=room_id, eventType=event_type, content=content
            )
        if encrypted.get("algorithm") != MEGOLM or "ciphertext" not in encrypted:
            raise EncryptionUnavailable("crypto_failed")
        return encrypted

    async def open_attachment(self, data: bytes, info: dict) -> bytes:
        """A file as it was before its sender encrypted it, or ValueError if it is not
        the one its event describes."""
        async with self.lock:
            try:
                opened = await self.sidecar.call(
                    "openAttachment", data=b64encode(data).decode(), info=info
                )
            except OperationFailed:
                raise ValueError("the attachment cannot be opened") from None
            except FAILURES:
                raise EncryptionUnavailable("crypto_failed") from None
        return b64decode(opened)

    async def seal_attachment(self, data: bytes) -> tuple[bytes, dict]:
        """A file encrypted with a new key, and what its event has to say to open it."""
        async with self.lock:
            sealed = await self.call("sealAttachment", data=b64encode(data).decode())
        return b64decode(sealed["data"]), sealed["info"]

    async def publish_identity(self, keys: dict, password: str | None):
        """The homeserver takes a first identity as it is. To replace one, it wants the
        account's password."""
        path = "/keys/device_signing/upload"
        response = await self.matrix.request("POST", path, json=keys)
        if response.status_code == 401 and password is not None:
            proof = {
                "type": "m.login.password",
                "identifier": {"type": "m.id.user", "user": self.user_id},
                "password": password,
                "session": response.json().get("session"),
            }
            response = await self.matrix.request(
                "POST", path, json={**keys, "auth": proof}
            )
        if response.status_code in (400, 401, 403):
            raise EncryptionUnavailable("cross_signing_refused")
        response.raise_for_status()

    async def publish(self, record: DeviceRecord, password: str | None):
        """Publish the device's keys and have the agent's own identity vouch for it."""
        async with self.lock:
            await self.flush()
            if record.cross_signed:
                return
            requests = await self.call("bootstrap")
            if requests["deviceKeys"]:
                await self.send(requests["deviceKeys"])
            await self.publish_identity(
                {
                    key: value
                    for key, value in requests["signingKeys"].items()
                    if value is not None
                },
                password,
            )
            await self.send(requests["signatures"])
            await self.send(await self.call("query", users=[self.user_id]))
            await self.records.mark_cross_signed(self.agent_id)

    async def close(self):
        await self.sidecar.close()


class Encryption:
    """Opens devices and keeps them open, one per agent."""

    def __init__(
        self,
        records: EncryptionRecords,
        directory: Path,
        key_file: Path,
        node: str = "node",
    ):
        self.records = records
        self.directory = directory
        self.key = read_secret(key_file)
        if len(self.key) < 32:
            raise ValueError("the crypto key must have at least 32 characters")
        path = shutil.which(node)
        if path is None:
            raise ValueError("encrypted rooms need Node.js")
        self.node = path
        self.devices: dict[str, Device] = {}
        self.states: dict[str, str] = {}
        self.retry_at: dict[str, float] = {}
        self.opening: dict[str, asyncio.Lock] = {}

    @classmethod
    def from_env(cls, records: EncryptionRecords) -> "Encryption | None":
        directory = os.environ.get("RIMPO_CRYPTO_DIR")
        key_file = os.environ.get("RIMPO_CRYPTO_KEY_FILE")
        if not directory and not key_file:
            return None
        if not directory or not key_file:
            raise ValueError("RIMPO_CRYPTO_DIR and RIMPO_CRYPTO_KEY_FILE go together")
        node = os.environ.get("RIMPO_NODE", "node")
        return cls(records, Path(directory), Path(key_file), node)

    def state(self, agent_id: str) -> str:
        device = self.devices.get(agent_id)
        if device is not None and device.alive:
            return "ready"
        return self.states.get(agent_id, "starting")

    def report(self, agent_id: str, state: str):
        if self.states.get(agent_id) != state:
            log.warning("Encryption for agent %s: %s", agent_id, state)
        self.states[agent_id] = state

    async def device(
        self, agent: Agent, matrix: Matrix, password: str | None = None
    ) -> Device:
        """The agent's open device. `password` is used once, if at all, to replace the
        account's cross-signing identity."""
        async with self.opening.setdefault(agent.id, asyncio.Lock()):
            device = self.devices.get(agent.id)
            if device is not None:
                if device.alive and device.matrix.headers == matrix.headers:
                    return device
                # It stopped, or the token file changed and may hold another session.
                self.devices.pop(agent.id)
                await device.close()
            now = asyncio.get_running_loop().time()
            if password is None and now < self.retry_at.get(agent.id, 0):
                raise EncryptionUnavailable(self.states[agent.id])
            try:
                device = await self.open(agent, matrix, password)
            except EncryptionUnavailable as error:
                self.report(agent.id, error.state)
                if error.state != "in_use":
                    self.retry_at[agent.id] = now + RETRY_AFTER
                raise
            self.report(agent.id, "ready")
            self.devices[agent.id] = device
            return device

    def store_path(self, agent_id: str, user_id: str, device_id: str) -> Path:
        # The homeserver chose the device ID, so it does not name a directory itself.
        name = sha256(f"{user_id}\0{device_id}".encode()).hexdigest()
        return self.directory / agent_id / name

    async def open(self, agent: Agent, matrix: Matrix, password: str | None) -> Device:
        identity = await matrix.session()
        user_id, device_id = identity["user_id"], identity.get("device_id")
        if user_id != agent.matrix_user_id or not device_id:
            raise EncryptionUnavailable("no_device")
        record = await self.records.device(agent.id)
        if record and record.device_id != device_id:
            raise EncryptionUnavailable("device_changed")
        path = self.store_path(agent.id, user_id, device_id)
        published = await matrix.device_key(user_id, device_id)
        if (record or published) and not (record and (path / DATABASE).exists()):
            raise EncryptionUnavailable("store_lost")
        if record and published and published != record.ed25519:
            raise EncryptionUnavailable("store_lost")
        path.mkdir(mode=0o700, parents=True, exist_ok=True)
        lock = os.open(path / "lock", os.O_RDWR | os.O_CREAT, 0o600)
        try:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise EncryptionUnavailable("in_use") from None
            sidecar = await Sidecar.start(self.node, lock)
        finally:
            os.close(lock)
        try:
            device, record = await self.take(
                agent, matrix, user_id, device_id, path, record, sidecar
            )
            await device.publish(record, password)
            return device
        except BaseException:
            sidecar.kill()
            await sidecar.process.wait()
            raise

    async def take(
        self,
        agent: Agent,
        matrix: Matrix,
        user_id: str,
        device_id: str,
        path: Path,
        record: DeviceRecord | None,
        sidecar: Sidecar,
    ) -> tuple[Device, DeviceRecord]:
        """Prove that this is the newest copy of the store, then make it ours."""
        state = path / "session"
        session = secrets.token_hex(16)
        if record:
            # Both values are there if the last start stopped halfway.
            known = state.read_text().split() if state.exists() else []
            if record.session not in known:
                raise EncryptionUnavailable("store_outdated")
            write_durably(state, f"{record.session} {session}")
        else:
            write_durably(state, session)
        try:
            keys = await sidecar.call(
                "open", user=user_id, device=device_id, path=str(path), key=self.key
            )
        except FAILURES:
            raise EncryptionUnavailable("store_unreadable") from None
        if record is None:
            record = DeviceRecord(
                device_id=device_id, ed25519=keys["ed25519"], session=session
            )
            if not await self.records.add_device(agent.id, record):
                raise EncryptionUnavailable("in_use")
        else:
            if keys["ed25519"] != record.ed25519:
                raise EncryptionUnavailable("store_lost")
            if not await self.records.change_session(agent.id, record.session, session):
                raise EncryptionUnavailable("in_use")
            write_durably(state, session)
        device = Device(agent.id, matrix, user_id, session, sidecar, self.records)
        return device, record

    async def release(self, agent_id: str):
        """Close an agent's device. Its store stays."""
        device = self.devices.pop(agent_id, None)
        self.states.pop(agent_id, None)
        self.retry_at.pop(agent_id, None)
        if device is not None:
            await device.close()

    async def erase(self, agent_id: str):
        """Erase a deleted agent's keys, for good."""
        await self.release(agent_id)
        await asyncio.to_thread(
            shutil.rmtree, self.directory / agent_id, ignore_errors=True
        )

    async def close(self):
        for agent_id in list(self.devices):
            await self.release(agent_id)


def write_durably(path: Path, text: str):
    """Replace a small file so that a power loss leaves the old or the new one."""
    temporary = path.with_suffix(".new")
    with open(
        os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w"
    ) as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    temporary.replace(path)
    directory = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)

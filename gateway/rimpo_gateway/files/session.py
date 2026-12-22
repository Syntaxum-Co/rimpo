"""One request about one file: opening it, what the model may do with it, and the files
it sends back. The file and its name stay in memory and are gone when the run ends."""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from functools import partial
from typing import TYPE_CHECKING

import httpx

from ..encryption import Device, EncryptionUnavailable, Unreadable, Untrusted
from ..integrations import Matrix, MediaTooLarge
from ..models import Agent
from .process import FileProcess
from .query import Query
from .refusals import FileRefused, explain
from .request import (
    MAX_FILE_BYTES,
    MIMETYPES,
    FileContent,
    file_name,
    read_file_content,
)

if TYPE_CHECKING:
    from ..worker import Worker

log = logging.getLogger(__name__)

DOWNLOAD_SECONDS = 60
MAX_SENT_FILES = 3


async def find(
    worker: "Worker",
    agent: Agent,
    matrix: Matrix,
    room_id: str,
    event_id: str,
    device: Device | None,
) -> FileContent:
    """The file an event of this room holds, asked for with the agent's own account."""
    event = await matrix.event(room_id, event_id)
    if (
        event is None
        or event.get("room_id", room_id) != room_id
        or event.get("event_id", event_id) != event_id
    ):
        raise FileRefused("not_found")
    if device is not None:
        # In the clear, or with a file in the clear, it could be the homeserver's own.
        if event.get("type") != "m.room.encrypted":
            raise FileRefused("untrusted")
        try:
            event = await device.read(
                room_id, worker.sealed_event(room_id, event), agent.encryption.devices
            )
        except Unreadable:
            raise FileRefused("no_key") from None
        except Untrusted:
            raise FileRefused("untrusted") from None
    if event.get("type") != "m.room.message" or not event.get("content"):
        raise FileRefused("not_found")
    content = read_file_content(event["content"])
    if content is None:
        raise FileRefused("unsupported")
    if (content.file is None) != (device is None):
        raise FileRefused("untrusted" if device else "unsupported")
    return content


async def fetch(matrix: Matrix, content: FileContent, device: Device | None) -> bytes:
    if (content.info.size or 0) > MAX_FILE_BYTES:
        raise FileRefused("too_large")
    uri = content.file.url if content.file else content.url
    try:
        async with asyncio.timeout(DOWNLOAD_SECONDS):
            data = await matrix.download(uri or "", MAX_FILE_BYTES)
    except MediaTooLarge:
        raise FileRefused("too_large") from None
    except (httpx.HTTPError, TimeoutError):
        raise FileRefused("unavailable") from None
    if data is None:
        raise FileRefused("not_found")
    if device is not None and content.file is not None:
        try:
            data = await device.open_attachment(
                data, content.file.model_dump(exclude={"url"})
            )
        except ValueError:
            raise FileRefused("unreadable") from None
    if not data:
        raise FileRefused("empty")
    return data


class SharedFile:
    """The file one run is about. Nothing here outlives the run."""

    def __init__(self, name: str, process: FileProcess):
        self.process = process
        self.description = {"name": name, **process.description}
        self.sent = 0

    @classmethod
    async def open(
        cls,
        worker: "Worker",
        agent: Agent,
        matrix: Matrix,
        job: dict,
        device: Device | None,
    ) -> "SharedFile":
        if agent.autonomous_tools is False or not agent.autonomous_tools.enabled:
            raise FileRefused("not_enabled")
        content = await find(
            worker, agent, matrix, job["room_id"], job["file"]["event_id"], device
        )
        data = await fetch(matrix, content, device)
        return cls(content.name, await FileProcess.open(data))

    async def close(self):
        await self.process.close()

    async def send(
        self,
        query: Query,
        kind: str,
        name: str,
        post: Callable[[str, str, bytes], Awaitable[None]],
    ) -> dict:
        """Post a result as a file. `post` checks access and encrypts."""
        if self.sent >= MAX_SENT_FILES:
            raise ValueError("no more files can be sent in this answer")
        result, data = await self.process.export(query, kind)
        self.sent += 1
        name = file_name(name, kind)
        await post(name, kind, data)
        return {"sent": name, **result}


async def post_file(
    worker: "Worker",
    agent: Agent,
    matrix: Matrix,
    job: dict,
    relation: dict,
    allowed: Callable[[], Awaitable[bool]],
    transaction_id: str,
    name: str,
    kind: str,
    data: bytes,
):
    """Upload a file and post it in the room, both encrypted if the room is."""
    room_id = job["room_id"]

    async def encrypted() -> bool:
        return bool(job.get("encrypted")) or (
            agent.encryption.enabled
            and await worker.room_encryption(matrix, room_id) is not None
        )

    try:
        if not await allowed():
            raise ValueError("access has ended")
        sealed = await encrypted()
        where: dict
        if sealed:
            device = await worker.device(agent, matrix)
            hidden, info = await device.seal_attachment(data)
            uri = await matrix.upload(hidden, "application/octet-stream")
            where = {"file": {**info, "url": uri}}
        else:
            where = {"url": await matrix.upload(data, MIMETYPES[kind])}

        async def still_allowed():
            # The room may have turned encryption on after a clear upload.
            if not await allowed() or await encrypted() != sealed:
                raise ValueError("the file could not be sent")
            return True

        await worker.deliver(
            partial(worker.post, agent, matrix, bool(job.get("encrypted"))),
            still_allowed,
            room_id,
            "m.room.message",
            transaction_id,
            {
                "msgtype": "m.file",
                "body": name,
                "filename": name,
                "info": {"mimetype": MIMETYPES[kind], "size": len(data)},
                "m.mentions": {},
                "m.relates_to": relation,
                **where,
            },
        )
    except (httpx.HTTPError, EncryptionUnavailable, KeyError) as error:
        log.warning("File not sent (%s)", type(error).__name__)
        raise ValueError("the file could not be sent") from None


def refusal_content(code: str, job: dict, relation: dict) -> dict:
    return {
        "msgtype": "m.notice",
        "body": explain(code, job["file"].get("language")),
        "m.mentions": {},
        "m.relates_to": relation,
    }

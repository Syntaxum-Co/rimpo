"""The Gateway's end of the isolated process that reads a person's file."""

import asyncio
import json
import sys
from pathlib import Path

from .query import MAX_FILE_ROWS, MAX_SHOWN_ROWS, Query
from .refusals import FileRefused

MAX_RETURNED_BYTES = 10 * 1024 * 1024
MAX_LINE = 1024 * 1024
OPEN_SECONDS = 40
QUERY_SECONDS = 20


class FileProcess:
    """Holds one file, for one run. The file is never on disk, and is gone when it ends."""

    def __init__(self, process: asyncio.subprocess.Process, description: dict):
        self.process = process
        self.description = description

    @classmethod
    async def open(cls, data: bytes) -> "FileProcess":
        if sys.platform != "linux":
            raise FileRefused("unavailable")
        try:
            process = await asyncio.create_subprocess_exec(
                sys.executable,
                "-I",
                str(Path(__file__).with_name("_worker.py")),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                cwd="/",
                env={},
                start_new_session=True,
                limit=MAX_LINE,
            )
        except OSError:
            raise FileRefused("unavailable") from None
        self = cls(process, {})
        try:
            self.description, _ = await self.call(
                {"op": "open", "size": len(data)}, data, seconds=OPEN_SECONDS
            )
            return self
        except BaseException as error:
            await self.close()
            # Out of memory or processor time, or a parser that gave up.
            if isinstance(error, ValueError) and not isinstance(error, FileRefused):
                raise FileRefused("too_large") from None
            raise

    async def call(
        self, request: dict, data: bytes = b"", *, seconds: float = QUERY_SECONDS
    ) -> tuple[dict, bytes]:
        stdin, stdout = self.process.stdin, self.process.stdout
        assert stdin and stdout
        try:
            async with asyncio.timeout(seconds):
                stdin.write(json.dumps(request).encode() + b"\n" + data)
                await stdin.drain()
                answer = json.loads(await stdout.readline())
                if answer["size"] > MAX_RETURNED_BYTES:
                    raise ValueError("the result is too large for a file")
                returned = await stdout.readexactly(answer["size"])
        except TimeoutError:
            self.kill()
            raise FileRefused("unavailable") from None
        except (OSError, EOFError, json.JSONDecodeError):
            self.kill()
            raise ValueError("the file took too much memory or time") from None
        except BaseException:
            # A late answer would be taken for the next one's.
            self.kill()
            raise
        if "refused" in answer:
            raise FileRefused(answer["refused"])
        if "error" in answer:
            raise ValueError(answer["error"])
        return answer["ok"], returned

    async def describe(self, sheet: str | None) -> dict:
        return (await self.call({"op": "describe", "sheet": sheet}))[0]

    async def query(self, query: Query) -> dict:
        request = {"op": "query", "query": query.model_dump(mode="json")}
        return (await self.call({**request, "limit": MAX_SHOWN_ROWS}))[0]

    async def export(self, query: Query, kind: str) -> tuple[dict, bytes]:
        request = {"op": "export", "query": query.model_dump(mode="json")}
        return await self.call({**request, "format": kind, "limit": MAX_FILE_ROWS})

    def kill(self):
        if self.process.returncode is None:
            self.process.kill()

    async def close(self):
        self.kill()
        await self.process.wait()

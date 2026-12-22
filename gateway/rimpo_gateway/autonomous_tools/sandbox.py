import asyncio
import json
import os
import signal
import sys
from collections.abc import Awaitable, Callable
from contextlib import suppress
from pathlib import Path
from typing import Protocol

from pydantic import JsonValue


class SandboxError(ValueError):
    pass


class Sandbox(Protocol):
    async def run(
        self,
        source: str,
        arguments: dict[str, JsonValue],
        fetch: Callable[[str], Awaitable[JsonValue]] | None = None,
    ) -> JsonValue:
        """`fetch` serves `fetch_json(url)`; it is passed only to tools that may use it."""
        ...


# A run that reads from the network also waits for it.
RUN_SECONDS = 3
NETWORK_RUN_SECONDS = 15
# One line from the subprocess: a request to read an address, or the result.
MAX_LINE = 256 * 1024


async def stop(process: asyncio.subprocess.Process):
    with suppress(ProcessLookupError):
        os.killpg(process.pid, signal.SIGKILL)
    await process.wait()


class MontySandbox:
    async def run(
        self,
        source: str,
        arguments: dict[str, JsonValue],
        fetch: Callable[[str], Awaitable[JsonValue]] | None = None,
    ) -> JsonValue:
        if sys.platform != "linux":
            raise SandboxError("Monty isolation requires Linux")
        payload = json.dumps(
            [source, arguments, fetch is not None], allow_nan=False
        ).encode()
        if len(payload) > 32768:
            raise SandboxError("sandbox request too large")

        process = None
        try:
            async with asyncio.timeout(NETWORK_RUN_SECONDS if fetch else RUN_SECONDS):
                process = await asyncio.create_subprocess_exec(
                    sys.executable,
                    "-I",
                    str(Path(__file__).with_name("_monty_worker.py")),
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    cwd="/",
                    env={},
                    start_new_session=True,
                    limit=MAX_LINE,
                )
                return await self.converse(process, payload, fetch)
        except TimeoutError:
            raise SandboxError("sandbox timed out") from None
        except OSError:
            raise SandboxError("sandbox unavailable") from None
        finally:
            if process is not None and process.returncode is None:
                await stop(process)

    async def converse(
        self,
        process: asyncio.subprocess.Process,
        payload: bytes,
        fetch: Callable[[str], Awaitable[JsonValue]] | None,
    ) -> JsonValue:
        """Answer what the tool reads, until it returns its result."""
        process.stdin.write(payload + b"\n")
        await process.stdin.drain()
        while line := await process.stdout.readline():
            message = json.loads(line)
            if "result" in message:
                return message["result"]
            if fetch is None:
                break
            # A failed read ends the run here: the tool never sees the reason.
            value = await fetch(message["fetch"])
            process.stdin.write(json.dumps(value).encode() + b"\n")
            await process.stdin.drain()
        kind = (await process.stderr.read()).strip()
        if kind in {b"MontyRuntimeError", b"MontySyntaxError", b"ValueError"}:
            raise SandboxError(f"sandbox rejected tool ({kind.decode()})")
        raise SandboxError("sandbox unavailable or resource limit exceeded")

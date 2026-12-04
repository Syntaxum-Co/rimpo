import asyncio
import json
import os
import signal
import sys
from contextlib import suppress
from pathlib import Path
from typing import Protocol

from pydantic import JsonValue


class SandboxError(ValueError):
    pass


class Sandbox(Protocol):
    async def run(self, source: str, arguments: dict[str, JsonValue]) -> JsonValue: ...


class MontySandbox:
    async def run(self, source: str, arguments: dict[str, JsonValue]) -> JsonValue:
        if sys.platform != "linux":
            raise SandboxError("Monty isolation requires Linux")
        payload = json.dumps([source, arguments], allow_nan=False).encode()
        if len(payload) > 32768:
            raise SandboxError("sandbox request too large")

        process = None
        try:
            async with asyncio.timeout(3):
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
                )
                output, stderr = await process.communicate(payload)
        except (TimeoutError, asyncio.CancelledError) as error:
            if process is not None:
                with suppress(ProcessLookupError):
                    os.killpg(process.pid, signal.SIGKILL)
                await process.communicate()
            if isinstance(error, TimeoutError):
                raise SandboxError("sandbox timed out") from None
            raise
        except OSError:
            raise SandboxError("sandbox unavailable") from None

        if process.returncode:
            kind = stderr.strip()
            if kind in {b"MontyRuntimeError", b"MontySyntaxError", b"ValueError"}:
                raise SandboxError(f"sandbox rejected tool ({kind.decode()})")
            raise SandboxError("sandbox unavailable or resource limit exceeded")
        return json.loads(output)

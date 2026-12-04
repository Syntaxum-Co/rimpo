"""Trusted adapter run in a fresh process with a minimal environment."""

import json
import resource
import sys

from pydantic_monty import Monty


def main():
    # Inherited by the Rust runtime subprocess.
    resource.setrlimit(resource.RLIMIT_CPU, (2, 2))
    resource.setrlimit(resource.RLIMIT_AS, (384 * 1024**2, 384 * 1024**2))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    source, arguments = json.load(sys.stdin)

    printed_bytes = 0

    def discard_print(_stream, content):
        nonlocal printed_bytes
        printed_bytes += len(content.encode())
        if printed_bytes > 8192:
            raise ValueError("print limit exceeded")

    with (
        Monty(max_processes=1, execution_clock="cpu", request_timeout=1) as pool,
        pool.checkout(
            limits={
                "max_feed_duration_secs": 0.25,
                "max_turn_duration_secs": 0.25,
                "max_memory": 8 * 1024**2,
                "max_recursion_depth": 64,
                "max_suspensions": 0,
                "max_total_sleep_secs": 0,
            }
        ) as session,
    ):
        result = session.feed_run(
            source, inputs={"arguments": arguments}, print_callback=discard_print
        )
    output = json.dumps(result, allow_nan=False)
    if len(output.encode()) > 8192:
        raise ValueError("result limit exceeded")
    print(output)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001
        # Messages may contain generated code or private input.
        print(type(error).__name__, file=sys.stderr)
        sys.exit(1)

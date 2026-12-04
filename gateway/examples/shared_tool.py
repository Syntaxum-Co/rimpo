"""Create, approve, rediscover and execute a pure Python tool with two agents."""

import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from rimpo_gateway.autonomous_tools import (
    AutonomousToolEngine,
    AutonomousTools,
    Principal,
    SQLiteRegistry,
)
from rimpo_gateway.autonomous_tools.loop import TurnResult, run_with_tools


async def permit() -> bool:
    return True


async def observe(_result: TurnResult) -> None:
    pass


async def main(path: Path) -> None:
    # Scripted model turns make the example reproducible without provider credentials.
    turns = iter(
        [
            {"tool": "search_tools", "query": "celsius"},
            {
                "tool": "create_tool",
                "draft": {
                    "name": "celsius_to_fahrenheit",
                    "description": "Convert a Celsius temperature to Fahrenheit",
                    "source": 'arguments["celsius"] * 9 / 5 + 32',
                    "cases": [{"arguments": {"celsius": 0}, "expected": 32.0}],
                },
            },
        ]
    )
    owner = Principal(
        workspace="example", team="operations", user="alice", agent="builder"
    )
    reader = owner.model_copy(update={"agent": "assistant"})
    options = AutonomousTools()
    engine = AutonomousToolEngine(SQLiteRegistry(path))

    async def builder(_instructions: str, prompt: str) -> TurnResult:
        call = next(turns, None)
        if call:
            return TurnResult(text=json.dumps(call))
        created = json.loads(prompt)["tool_history"][-1]
        if created["tool"] == "create_tool":
            return TurnResult(
                text=json.dumps(
                    {
                        "tool": "publish_tool",
                        "id": created["result"]["id"],
                        "scope": "team",
                    }
                )
            )
        return TurnResult(text="Submitted the conversion tool for approval.")

    creation = await run_with_tools(
        engine,
        owner,
        options,
        "Create and share a Celsius conversion tool with my team.",
        builder,
        permit,
        permit,
        observe,
    )
    print(creation.text)
    (tool,) = await engine.discover(owner)
    await engine.approve(owner.workspace, tool["id"], tool["version"], "team")

    async def assistant(_instructions: str, prompt: str) -> TurnResult:
        if not prompt.startswith("{"):
            call = {"tool": "search_tools", "query": "celsius"}
        else:
            last = json.loads(prompt)["tool_history"][-1]
            if last["tool"] == "execute_tool":
                return TurnResult(text=f"25 °C = {last['result']['output']} °F")
            call = {
                "tool": "execute_tool",
                "id": last["result"][0]["id"],
                "arguments": {"celsius": 25},
            }
        return TurnResult(text=json.dumps(call))

    new_session = AutonomousToolEngine(SQLiteRegistry(path))
    answer = await run_with_tools(
        new_session,
        reader,
        options,
        "Convert 25 °C to Fahrenheit.",
        assistant,
        permit,
        permit,
        observe,
    )
    print(answer.text)


if __name__ == "__main__":
    with TemporaryDirectory() as directory:
        asyncio.run(main(Path(directory) / "tools.sqlite"))

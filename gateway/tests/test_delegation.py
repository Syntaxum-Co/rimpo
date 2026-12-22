import asyncio
import json

import pytest
from conftest import ALICE, BOB, OPERATOR_TOKEN, OTHER_ROOM, ROOM
from test_orchestration import answer, ask, status

from rimpo_gateway.autonomous_tools import loop
from rimpo_gateway.memory import MAX_NOTES

pytestmark = pytest.mark.asyncio

OPERATOR = {"Authorization": f"Bearer {OPERATOR_TOKEN}"}


def delegate(agent, task="Do it"):
    return {"tool": "delegate", "agent": agent, "task": task}


def play(gateway, **parts):
    """Give each agent its own list of answers; the last one repeats."""
    remaining = {name: list(steps) for name, steps in parts.items()}

    async def complete(agent, prompt):
        steps = remaining[agent.id]
        step = steps.pop(0) if len(steps) > 1 else steps[0]
        if callable(step):
            step = await step(prompt)
        return answer(step, tokens=10)

    gateway.provider.answer = complete


async def add(gateway, name, **changes):
    """Another agent with its own Matrix account, in the same rooms."""
    user = f"@{name}:test"
    for members in gateway.matrix.members.values():
        members.add(user)
    return await gateway.configure(id=name, matrix_user_id=user, name=name, **changes)


async def run(gateway, agent, event="$one"):
    await gateway.worker.execute(await ask(gateway, agent, event))
    return await gateway.store.jobs.find().sort("created_at", 1).to_list()


def results(gateway):
    """What the first agent was told after its last tool call."""
    prompt = [prompt for name, prompt in gateway.provider.calls if name == "helper"][-1]
    return json.loads(prompt)["tool_history"][-1]["result"]


async def test_delegated_run_is_linked_and_only_the_first_agent_answers(gateway):
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer")
    play(
        gateway, helper=[delegate("writer", "Write a title"), "Final"], writer=["Title"]
    )
    parent, child = await run(gateway, agent)
    assert parent["status"] == child["status"] == "completed"
    assert child["parent_id"] == child["root_id"] == parent["_id"]
    assert (child["agent_id"], child["depth"], child["sender"]) == ("writer", 1, ALICE)
    assert child["expires_at"] > child["created_at"]
    assert child["usage"]["prompt_tokens"] == 10
    assert parent["tool_calls"][0]["tool_id"] == child["_id"]
    assert results(gateway)["answer"] == "Title"
    assert gateway.provider.calls[1] == ("writer", "Write a title")
    messages = gateway.matrix.answers
    assert len(messages) == 1 and messages[0]["body"].startswith("Final")
    # The room sees who was asked, not what was asked or answered.
    assert gateway.matrix.steps == [
        {
            "version": 1,
            "state": "done",
            "steps": [
                {
                    "tool": "delegate",
                    "label": "Ask another agent: writer",
                    "status": "done",
                }
            ],
        }
    ]
    assert "title" not in str(gateway.matrix.sent[0]).lower()
    # Finished runs keep no copy of the task or the answer.
    assert "Write a title" not in str([parent, child])


async def test_delegation_is_off_unless_configured(gateway):
    agent = await gateway.configure()
    await add(gateway, "writer")
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    assert len(await run(gateway, agent)) == 1
    assert "error" in results(gateway)
    assert all(name == "helper" for name, _ in gateway.provider.calls)


async def test_the_room_sees_the_steps_of_the_whole_chain_before_the_answer(gateway):
    tool = await gateway.publish()
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer")
    play(
        gateway,
        helper=[
            {"tool": "list_tools"},
            delegate("writer"),
            delegate("nobody"),
            "Final",
        ],
        writer=[
            {"tool": "execute_tool", "id": tool, "arguments": {"value": 41}},
            "Title",
        ],
    )
    await run(gateway, agent)
    (block,) = gateway.matrix.steps
    assert [(step["label"], step["status"]) for step in block["steps"]] == [
        ("Use a tool: double", "done"),
        ("Ask another agent: writer", "done"),
        ("Ask another agent", "failed"),
    ]
    first = gateway.matrix.sent[0][2]
    assert first["body"].splitlines()[0] == "✓ Use a tool: double"
    assert "41" not in str(first) and "82" not in str(first)
    assert gateway.matrix.sent[1][2]["body"].startswith("Final")


async def test_steps_that_cannot_be_posted_do_not_cost_the_answer(gateway, monkeypatch):
    monkeypatch.setattr("rimpo_gateway.worker.RETRY_DELAY", 0)
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer")
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    gateway.matrix.fail_sends = 3
    await run(gateway, agent)
    assert gateway.matrix.steps == []
    assert gateway.matrix.answers[0]["body"].startswith("Final")
    assert await status(gateway) == "completed"


async def test_only_listed_agents_can_be_called(gateway):
    agent = await gateway.configure(delegates=["editor"])
    await add(gateway, "writer")
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    assert len(await run(gateway, agent)) == 1
    assert results(gateway) == {"error": "agent unavailable"}


@pytest.mark.parametrize(
    "changes",
    [
        {"enabled": False},
        {"rooms": {}},
        {"provider": "openai"},
        {
            "rooms": {
                ROOM: {"share_with_provider": "openrouter", "allowed_senders": [BOB]}
            }
        },
    ],
)
async def test_the_other_agent_must_also_serve_this_person_here(gateway, changes):
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer", **changes)
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    assert len(await run(gateway, agent)) == 1
    assert results(gateway) == {"error": "agent unavailable"}
    assert await status(gateway) == "completed"


async def test_missing_account_and_spent_quota_are_reported_to_the_model(gateway):
    agent = await gateway.configure(delegates=["writer"])
    writer = await add(gateway, "writer", daily_request_limit=1)
    assert await gateway.worker.reserve(writer)
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    await run(gateway, agent)
    assert results(gateway) == {"error": "agent reached its daily limit"}
    (gateway.worker.secret_dir / "writer.token").unlink()
    play(gateway, helper=[delegate("writer"), "Final"], writer=["Title"])
    await run(gateway, agent, "$two")
    assert results(gateway) == {"error": "agent unavailable"}


async def test_an_agent_cannot_appear_twice_in_a_chain(gateway):
    agent = await gateway.configure(delegates=["helper", "writer"])
    await add(gateway, "writer", delegates=["helper"])
    seen = []

    async def record(prompt):
        seen.append(json.loads(prompt)["tool_history"][-1]["result"])
        return "Title"

    play(
        gateway,
        helper=[delegate("helper"), delegate("writer"), "Final"],
        writer=[delegate("helper"), record],
    )
    runs = await run(gateway, agent)
    assert [item["agent_id"] for item in runs] == ["helper", "writer"]
    assert seen == [{"error": "that agent is already working on this request"}]


async def test_chain_depth_is_limited(gateway):
    agent = await gateway.configure(delegates=["a"])
    await add(gateway, "a", delegates=["b"])
    await add(gateway, "b", delegates=["c"])
    await add(gateway, "c")
    play(
        gateway,
        helper=[delegate("a"), "Final"],
        a=[delegate("b"), "A"],
        b=[delegate("c"), "B"],
        c=["C"],
    )
    runs = await run(gateway, agent)
    assert [(item["agent_id"], item.get("depth")) for item in runs] == [
        ("helper", None),
        ("a", 1),
        ("b", 2),
    ]
    assert {item.get("root_id", runs[0]["_id"]) for item in runs} == {runs[0]["_id"]}
    assert runs[2]["parent_id"] == runs[1]["_id"]


async def test_the_chain_shares_one_turn_and_token_budget(gateway, monkeypatch):
    agent = await gateway.configure(delegates=["writer"], daily_request_limit=100)
    await add(gateway, "writer", daily_request_limit=100)
    play(gateway, helper=[delegate("writer"), "Final"], writer=[{"tool": "list_tools"}])
    await run(gateway, agent)
    # The child loops until the budget ends, but leaves its parent a turn to answer.
    assert len(gateway.provider.calls) == loop.MAX_STEPS
    assert gateway.provider.calls[-1][0] == "helper"
    assert gateway.matrix.answers[0]["body"].startswith("Final")

    gateway.provider.calls.clear()
    monkeypatch.setattr(loop, "MAX_REPORTED_TOKENS", 25)
    play(gateway, helper=[delegate("writer")], writer=[{"tool": "list_tools"}])
    await run(gateway, agent, "$two")
    # 10 for the parent and two turns of 10 for the child use it up together.
    assert [name for name, _ in gateway.provider.calls][:3] == [
        "helper",
        "writer",
        "writer",
    ]
    assert len(gateway.provider.calls) <= 4


async def test_a_slow_child_expires_and_the_parent_still_answers(gateway, monkeypatch):
    monkeypatch.setattr(loop, "RUN_SECONDS", 12)
    monkeypatch.setattr("rimpo_gateway.worker.DELEGATION_MARGIN", 8)
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer")

    async def hang(prompt):
        await asyncio.sleep(30)

    play(gateway, helper=[delegate("writer"), "Final"], writer=[hang])
    parent, child = await run(gateway, agent)
    assert (parent["status"], child["status"]) == ("completed", "expired")
    assert results(gateway) == {"error": "the other agent could not finish"}


async def test_losing_access_stops_the_whole_chain(gateway):
    agent = await gateway.configure(delegates=["writer"])
    await add(gateway, "writer")

    async def disable_parent(prompt):
        await gateway.configure(delegates=["writer"], enabled=False)
        return {"tool": "list_tools"}

    play(gateway, helper=[delegate("writer"), "Final"], writer=[disable_parent, "More"])
    parent, _ = await run(gateway, agent)
    assert parent["status"] == "delivery_denied"
    assert len(gateway.provider.calls) == 2
    assert gateway.matrix.sent == []


# Room memory


async def test_memory_is_off_by_default_and_stays_in_its_room(gateway):
    agent = await gateway.configure()
    play(gateway, helper=[{"tool": "remember", "text": "Standup is at 9"}, "Final"])
    await run(gateway, agent)
    assert "error" in results(gateway)
    assert await gateway.store.memory.notes("helper", ROOM) == []

    agent = await gateway.configure(room_memory=True)
    play(gateway, helper=[{"tool": "remember", "text": "Standup is at 9"}, "Final"])
    await run(gateway, agent, "$two")
    (note,) = await gateway.store.memory.notes("helper", ROOM)
    assert (note.text, note.author) == ("Standup is at 9", ALICE)
    assert await gateway.store.memory.notes("helper", OTHER_ROOM) == []
    assert await gateway.store.memory.notes("writer", ROOM) == []

    play(gateway, helper=[{"tool": "forget", "note": note.id}, "Final"])
    gateway.provider.calls.clear()
    await run(gateway, agent, "$three")
    first = json.loads(gateway.provider.calls[0][1])
    assert first["room_memory"] == [{"id": note.id, "text": "Standup is at 9"}]
    assert await gateway.store.memory.notes("helper", ROOM) == []


async def test_memory_is_bounded_under_concurrency_and_masks_secrets(gateway):
    memory = gateway.store.memory
    await asyncio.gather(
        *(
            memory.remember("helper", ROOM, ALICE, f"note {index}")
            for index in range(40)
        )
    )
    assert len(await memory.notes("helper", ROOM)) == MAX_NOTES
    await memory.remember("helper", ROOM, ALICE, "key sk-abcdefghijklmnopqrstuv")
    newest = (await memory.notes("helper", ROOM))[-1]
    assert newest.text == "key [redacted]"
    assert len(await memory.notes("helper", ROOM)) == MAX_NOTES
    assert await gateway.store.memory.rooms.count_documents({}) == 1


async def test_a_full_memory_still_fits_the_context(gateway):
    agent = await gateway.configure(room_memory=True)
    for _ in range(MAX_NOTES):
        await gateway.store.memory.remember("helper", ROOM, ALICE, "é" * 500)
    play(gateway, helper=["Final"])
    await run(gateway, agent)
    kept = json.loads(gateway.provider.calls[0][1])["room_memory"]
    stored = await gateway.store.memory.notes("helper", ROOM)
    assert 0 < len(kept) < MAX_NOTES
    assert kept[-1]["id"] == stored[-1].id
    assert gateway.matrix.answers[0]["body"].startswith("Final")

    # A request that leaves no room for notes is still answered.
    job = await ask(gateway, agent, "$long", "é" * 4000)
    await gateway.worker.execute(job)
    assert gateway.provider.calls[-1][1] == "é" * 4000


async def test_administrators_can_read_and_clear_memory(gateway):
    await gateway.configure(room_memory=True)
    await gateway.store.memory.remember("helper", ROOM, ALICE, "Standup is at 9")
    path = f"/agents/helper/rooms/{ROOM}/memory"
    member = {"Authorization": "Bearer bob"}
    for method in ("GET", "DELETE"):
        refused = await gateway.http.request(
            method, "/v1/workspace" + path, headers=member
        )
        assert refused.status_code == 403
    notes = (await gateway.http.get("/v1" + path, headers=OPERATOR)).json()
    assert notes[0]["text"] == "Standup is at 9"
    cleared = await gateway.http.delete("/v1" + path, headers=OPERATOR)
    assert cleared.status_code == 204
    assert (
        await gateway.http.delete("/v1" + path, headers=OPERATOR)
    ).status_code == 404
    assert (await gateway.store.audit.page(None, 1))[0]["action"] == "memory.clear"

    await gateway.store.memory.remember("helper", ROOM, ALICE, "Again")
    await gateway.store.delete_agent("helper")
    assert await gateway.store.memory.notes("helper", ROOM) == []

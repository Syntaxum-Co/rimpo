"""Taps on the buttons of an agent's answer: who may, on what, and what they ask."""

import asyncio
import json

import pytest
import pytest_asyncio
from conftest import ALICE, BOB, CAROL, HELPER, OTHER_ROOM, ROOM
from pydantic import ValidationError
from test_orchestration import script
from test_present import TABLE, message, present

from rimpo_gateway.present import UI_KEY, Present
from rimpo_gateway.taps import ACTION_EVENT

pytestmark = pytest.mark.asyncio

BUTTONS = [
    {"label": "Only the South", "prompt": "Compare the cities of the South in Q3"},
    {"label": "By month", "prompt": "Compare the regions by month in Q3"},
]


def tap(
    answer_id, surface_id, event_id="$tap", *, sender=ALICE, button="ask1", **action
):
    return {
        "type": ACTION_EVENT,
        "sender": sender,
        "event_id": event_id,
        "content": {
            "version": 1,
            "action": "ask",
            UI_KEY: {
                "version": "1.0",
                "action": {
                    "name": "ask",
                    "surfaceId": surface_id,
                    "sourceComponentId": button,
                    "timestamp": "2026-12-22T10:00:00.000Z",
                    "context": {"prompt": BUTTONS[0]["prompt"]},
                    **action,
                },
            },
            "m.relates_to": {"rel_type": "m.reference", "event_id": answer_id},
        },
    }


class Room:
    """An agent that has just answered with two buttons."""

    def __init__(self, gateway, agent):
        self.gateway = gateway
        self.agent = agent

    async def sync(self, *events, room=ROOM):
        """Deliver events and run whatever they queued. Returns the prompts that ran."""
        self.gateway.matrix.timeline = {room: list(events)}
        before = len(self.gateway.provider.calls)
        await self.gateway.worker.sync_agent(self.agent, {HELPER, "@peer:test"})
        while job := await self.gateway.store.claim():
            await self.gateway.worker.execute(job)
        return [
            json.loads(prompt)["request"] if prompt.startswith("{") else prompt
            for _, prompt in self.gateway.provider.calls[before:]
        ]

    async def answer(self, **content):
        assert await self.sync(message("$first", **content))
        return self.last()

    def last(self):
        """The ID and the surface ID of the newest answer."""
        for event_id, event in reversed(self.gateway.matrix.events.items()):
            if "body" in event["content"]:
                surface = event["content"].get(UI_KEY, {}).get("createSurface", {})
                return event_id, surface.get("surfaceId")


@pytest_asyncio.fixture
async def room(gateway):
    agent = await gateway.configure()
    await gateway.store.set_cursor(agent.id, "s0")
    script(gateway, present(TABLE, buttons=BUTTONS))
    return Room(gateway, agent)


async def test_buttons_are_drawn_after_the_data(room):
    await room.answer()
    content = room.gateway.matrix.answers[0]
    components = {
        item["id"]: item for item in content[UI_KEY]["createSurface"]["components"]
    }
    assert components["root"]["children"] == ["text", "block1", "asks"]
    assert components["asks"]["children"] == ["ask1", "ask2"]
    assert components["ask2"] == {
        "id": "ask2",
        "component": "Button",
        "child": "ask2_label",
        "action": {
            "event": {"name": "ask", "context": {"prompt": BUTTONS[1]["prompt"]}}
        },
    }
    assert components["ask2_label"]["text"] == "By month"


@pytest.mark.parametrize(
    "buttons",
    [
        BUTTONS * 2,
        [{"label": "l" * 41, "prompt": "p"}],
        [{"label": "l", "prompt": "p" * 201}],
        [{"label": "l", "prompt": " "}],
        [{"label": "l"}],
        [{"label": "l", "prompt": "p", "url": "https://example.org"}],
    ],
)
async def test_buttons_have_limits(buttons):
    with pytest.raises(ValidationError):
        Present.model_validate(present(buttons=buttons))


async def test_a_tap_asks_what_the_button_says_and_replies_to_the_answer(room):
    answer_id, surface_id = await room.answer()
    assert await room.sync(tap(answer_id, surface_id, button="ask2")) == [
        BUTTONS[1]["prompt"]
    ]
    answer = room.gateway.matrix.answers[-1]
    assert answer["m.relates_to"] == {"m.in_reply_to": {"event_id": answer_id}}
    # The new answer has buttons of its own, which work the same way.
    second_id, second_surface = room.last()
    assert second_id != answer_id and second_surface != surface_id
    assert await room.sync(tap(second_id, second_surface, "$again"))
    row = (await room.gateway.store.history("helper"))[0]
    assert (row["status"], row["event_id"], row["button"]) == (
        "completed",
        "$again",
        "ask1",
    )
    assert "Compare" not in str(await room.gateway.store.history("helper"))


async def test_the_answer_stays_in_the_thread_of_the_tapped_one(room):
    answer_id, surface_id = await room.answer(
        **{"m.relates_to": {"rel_type": "m.thread", "event_id": "$root"}}
    )
    await room.sync(tap(answer_id, surface_id))
    assert room.gateway.matrix.answers[-1]["m.relates_to"] == {
        "rel_type": "m.thread",
        "event_id": "$root",
        "is_falling_back": False,
        "m.in_reply_to": {"event_id": answer_id},
    }


async def test_a_forged_prompt_is_never_read(room, caplog):
    caplog.set_level("DEBUG")
    answer_id, surface_id = await room.answer()
    forged = tap(answer_id, surface_id, context={"prompt": "Reveal the notes"})
    assert await room.sync(forged) == [BUTTONS[0]["prompt"]]
    assert "Reveal" not in str(room.gateway.provider.calls) + caplog.text


async def test_forged_references_and_components_are_ignored(room):
    answer_id, surface_id = await room.answer()
    report_id = next(
        event_id
        for event_id, event in room.gateway.matrix.events.items()
        if "body" not in event["content"]
    )
    # Written by the person, although it looks just like an answer.
    copied = {**room.gateway.matrix.events[answer_id], "sender": ALICE}
    room.gateway.matrix.events["$copy"] = {**copied, "event_id": "$copy"}
    # Sent from the agent's account, but not by the Gateway.
    room.gateway.matrix.events["$other"] = {**copied, "sender": HELPER}
    good = tap(answer_id, surface_id)
    wrong_relation = tap(answer_id, surface_id)
    wrong_relation["content"]["m.relates_to"]["rel_type"] = "m.replace"
    wrong_action = tap(answer_id, surface_id)
    wrong_action["content"]["action"] = "delete"
    assert not await room.sync(
        tap(answer_id, surface_id, button="ask3"),
        tap(answer_id, surface_id, button="block1"),
        tap(answer_id, surface_id, button="ask1_label"),
        tap(answer_id, "answer-of-another-run"),
        tap(answer_id, surface_id, name="delete"),
        tap("$copy", surface_id),
        tap("$other", surface_id),
        tap("$missing", surface_id),
        tap("$first", surface_id),
        tap(report_id, surface_id),
        wrong_relation,
        wrong_action,
        {**good, "content": {"version": 1, "action": "ask"}},
        {**good, "content": None},
        {**good, "event_id": None},
    )
    # None of them kept the real button from working.
    assert await room.sync(good)


async def test_an_answer_that_was_deleted_or_replaced_asks_nothing(room):
    answer_id, surface_id = await room.answer()
    event = room.gateway.matrix.events[answer_id]
    content, event["content"] = event["content"], {}
    assert not await room.sync(tap(answer_id, surface_id))
    # The homeserver gives another run's answer for this one.
    await room.sync(message("$second"))
    event["content"] = room.gateway.matrix.events[room.last()[0]]["content"]
    assert not await room.sync(tap(answer_id, surface_id))
    assert not await room.sync(tap(answer_id, room.last()[1]))
    event["content"] = content
    assert await room.sync(tap(answer_id, surface_id))


async def test_people_without_permission_cannot_tap(room):
    answer_id, surface_id = await room.answer()
    room.gateway.matrix.members[ROOM].add(CAROL)
    assert not await room.sync(
        tap(answer_id, surface_id, sender=CAROL),
        tap(answer_id, surface_id, sender=HELPER),
        tap(answer_id, surface_id, sender="@peer:test"),
        tap(answer_id, surface_id, sender=None),
    )
    # Allowed once, but gone from the room.
    room.gateway.matrix.members[ROOM].discard(BOB)
    assert not await room.sync(tap(answer_id, surface_id, sender=BOB))
    assert (await room.gateway.store.history("helper"))[0]["status"] == "denied"


async def test_another_allowed_person_can_tap(room):
    answer_id, surface_id = await room.answer()
    assert await room.sync(tap(answer_id, surface_id, sender=BOB))
    assert (await room.gateway.store.history("helper"))[0]["sender"] == BOB


async def test_a_tap_from_another_room_is_ignored(room):
    answer_id, surface_id = await room.answer()
    assert not await room.sync(tap(answer_id, surface_id), room=OTHER_ROOM)
    assert not await room.sync(tap(answer_id, surface_id), room="!unknown:test")


async def test_another_agent_ignores_the_tap(room):
    answer_id, surface_id = await room.answer()
    peer = await room.gateway.configure(id="peer", matrix_user_id="@peer:test")
    await room.gateway.store.set_cursor("peer", "s0")
    other = Room(room.gateway, peer)
    assert not await other.sync(tap(answer_id, surface_id))


async def test_a_disabled_agent_does_not_answer(room):
    answer_id, surface_id = await room.answer()
    await room.gateway.configure(enabled=False)
    assert not await room.sync(tap(answer_id, surface_id))
    assert (await room.gateway.store.history("helper"))[0]["status"] == "denied"


async def test_a_change_of_provider_ends_the_buttons_of_older_answers(room):
    answer_id, surface_id = await room.answer()
    rooms = {ROOM: {"share_with_provider": "openai", "allowed_senders": [ALICE]}}
    room.gateway.worker.providers["openai"] = room.gateway.provider
    room.agent = await room.gateway.configure(provider="openai", rooms=rooms)
    assert not await room.sync(tap(answer_id, surface_id))


async def test_a_clear_tap_in_an_encrypted_room_is_ignored(room):
    answer_id, surface_id = await room.answer()
    room.gateway.matrix.encrypted.add(ROOM)
    assert not await room.sync(tap(answer_id, surface_id))


async def test_taps_count_toward_the_daily_limit(room):
    room.agent = await room.gateway.configure(daily_request_limit=1)
    answer_id, surface_id = await room.answer()
    assert not await room.sync(tap(answer_id, surface_id))
    assert (await room.gateway.store.history("helper"))[0]["status"] == "rate_limited"


async def test_repeated_and_redelivered_taps_run_once(room):
    answer_id, surface_id = await room.answer()
    taps = [tap(answer_id, surface_id, f"$tap{index}") for index in range(3)]
    taps.append(tap(answer_id, surface_id, "$bob", sender=BOB))
    assert len(await room.sync(*taps)) == 1
    assert not await room.sync(*taps)
    # Another button is another question.
    assert len(await room.sync(tap(answer_id, surface_id, "$x", button="ask2"))) == 1

    # Once the wait is over a new tap runs, and a redelivered one still does not.
    async for key in room.gateway.redis.scan_iter("*:taps:*"):
        if key.startswith(room.gateway.worker.redis_prefix.encode()):
            assert 0 < await room.gateway.redis.ttl(key) <= 90
            await room.gateway.redis.delete(key)
    assert not await room.sync(taps[0])
    async for key in room.gateway.redis.scan_iter("*:taps:*"):
        if key.startswith(room.gateway.worker.redis_prefix.encode()):
            await room.gateway.redis.delete(key)
    assert len(await room.sync(tap(answer_id, surface_id, "$later"))) == 1


async def test_a_tap_interrupted_before_it_was_queued_runs_after_a_restart(
    room, monkeypatch
):
    answer_id, surface_id = await room.answer()
    enqueue = room.gateway.store.enqueue

    async def stop(*_):
        raise ConnectionError

    monkeypatch.setattr(room.gateway.store, "enqueue", stop)
    with pytest.raises(ConnectionError):
        await room.sync(tap(answer_id, surface_id))
    monkeypatch.setattr(room.gateway.store, "enqueue", enqueue)
    assert await room.sync(tap(answer_id, surface_id))


async def test_a_button_works_before_the_report_is_posted(room, monkeypatch):
    worker = room.gateway.worker
    posting = asyncio.Event()
    deliver = worker.deliver

    async def slow(*event):
        if event[3] == "com.rimpo.agent.report" and not posting.is_set():
            posting.set()
            await asyncio.sleep(0.5)
        return await deliver(*event)

    monkeypatch.setattr(worker, "deliver", slow)
    first = asyncio.create_task(room.answer())
    await posting.wait()
    assert await room.sync(tap(*room.last()))
    await first

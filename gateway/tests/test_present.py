"""Answers with tables, figures and charts, from the model's JSON to the room."""

import json

import pytest
from conftest import ALICE, HELPER, ROOM
from pydantic import ValidationError
from test_orchestration import script, status

from rimpo_gateway.integrations import REPORT_EVENT
from rimpo_gateway.models import Completion
from rimpo_gateway.present import (
    CAPABILITIES_KEY,
    CATALOG,
    MAX_ANSWER_BYTES,
    UI_KEY,
    Present,
    json_size,
    number,
    problems,
    read_call,
)

TABLE = {
    "type": "table",
    "title": "By region",
    "columns": [
        {"label": "Region"},
        {"label": "Revenue", "type": "number", "currency": "BRL"},
        {"label": "Share", "type": "number", "unit": "%"},
    ],
    "rows": [["South", 48210.5, 57], ["North", None, 43]],
}
STATS = {
    "type": "stats",
    "items": [
        {"label": "Orders", "value": 158, "change": "+12% on Q2", "trend": "up"},
        {"label": "Latency", "value": 0.1 + 0.2, "unit": "ms"},
    ],
}
CHART = {
    "type": "chart",
    "kind": "bar",
    "title": "Orders per month",
    "summary": "Orders grew every month.",
    "labels": ["Jul", "Aug"],
    "series": [
        {"label": "2025", "values": [42, None]},
        {"label": "2026", "values": [55, 61.5]},
    ],
}


def present(*blocks, **fields):
    return {
        "tool": "present",
        "text": "South leads.",
        "blocks": list(blocks or (TABLE,)),
        **fields,
    }


def message(event_id="$one", *, draws=True, body="Compare the regions", **content):
    capabilities = {CAPABILITIES_KEY: {"1.0": {"supportedCatalogIds": [CATALOG]}}}
    return {
        "type": "m.room.message",
        "sender": ALICE,
        "event_id": event_id,
        "content": {
            "msgtype": "m.text",
            "body": f"--openrouter {body}",
            "m.mentions": {"user_ids": [HELPER]},
            **(capabilities if draws else {}),
            **content,
        },
    }


async def run(gateway, agent, event):
    from rimpo_gateway.worker import invocation_from_event

    invocation = invocation_from_event(agent, ROOM, event, set())
    assert await gateway.store.enqueue(agent, invocation)
    await gateway.worker.execute(await gateway.store.claim())
    return gateway.matrix.answers[-1]


def holds_fraction(value):
    if isinstance(value, dict):
        return any(map(holds_fraction, value.values()))
    if isinstance(value, list):
        return any(map(holds_fraction, value))
    return isinstance(value, float)


# The action's own rules


def test_the_surface_and_the_text_hold_the_same_data():
    answer = Present.model_validate(present(STATS, CHART, TABLE, source="orders.csv"))
    surface = answer.surface("answer-1")["createSurface"]
    root, text, stats, chart, table, source = surface["components"]
    assert (surface["surfaceId"], surface["catalogId"]) == ("answer-1", CATALOG)
    assert root["children"] == ["text", "block1", "block2", "block3", "source"]
    assert text == {"id": "text", "component": "Text", "text": "South leads."}
    assert stats["component"] == "Stats" and stats["items"][1]["value"] == "0.3"
    assert chart["component"] == "Chart" and chart["kind"] == "bar"
    assert chart["series"][0]["values"] == [42, None]
    assert table == {
        "id": "block3",
        "component": "Table",
        "title": "By region",
        "columns": [
            {"label": "Region", "type": "text"},
            {"label": "Revenue", "type": "number", "currency": "BRL"},
            {"label": "Share", "type": "number", "unit": "%"},
        ],
        "rows": [["South", "48210.5", 57], ["North", None, 43]],
    }
    assert source == {"id": "source", "component": "Source", "label": "orders.csv"}
    assert not holds_fraction(surface)
    assert answer.body() == (
        "South leads.\n\n"
        "Orders: 158 (↑ +12% on Q2)\nLatency: 0.3 ms\n\n"
        "Orders per month\nOrders grew every month.\n"
        "| 2025 | 2026\nJul | 42 | 55\nAug | - | 61.5\n\n"
        "By region\nRegion | Revenue | Share\n"
        "South | BRL 48210.5 | 57%\nNorth | - | 43%\n\n"
        "Source: orders.csv"
    )


@pytest.mark.parametrize(
    ("value", "written"),
    [
        (42, 42),
        (42.0, 42),
        (-0.0, 0),
        (10**15, 10**15),
        (1e15, 10**15),
        (48210.5, "48210.5"),
        ("48210.50", "48210.5"),
        (0.1 + 0.2, "0.3"),
        (1.1 * 3, "3.3"),
        (1e-7, "0.0000001"),
        (-2.5e-10, "-0.00000000025"),
        (123456789012.25, "123456789012.25"),
    ],
)
def test_numbers_are_whole_or_plain_decimal_strings(value, written):
    result = number(value)
    assert result == written and type(result) is type(written)


@pytest.mark.parametrize(
    "value",
    [
        10**15 + 1,
        -1e16,
        1e300,
        1e-300,
        float("nan"),
        float("inf"),
        True,
        "12",
        "1e5",
        "1,5",
    ],
)
def test_other_numbers_are_refused(value):
    with pytest.raises(ValueError):
        number(value)


def table(columns=1, rows=1, **fields):
    return {
        "type": "table",
        "columns": [{"label": "A"}] * columns,
        "rows": [["x"] * columns] * rows,
        **fields,
    }


def chart(kind="bar", labels=1, series=1, **fields):
    return {
        **CHART,
        "kind": kind,
        "labels": ["x"] * labels,
        "series": [{"label": "S", "values": [1] * labels}] * series,
        **fields,
    }


def stats(count=1, **fields):
    return {"type": "stats", "items": [{"label": "A", "value": 1, **fields}] * count}


@pytest.mark.parametrize(
    "answer",
    [
        present(table(8, 50, title="t" * 120)),
        present(chart("bar", 24, 6, summary="s" * 300), chart("line", 60, 6)),
        present(stats(6), stats(), stats(), source="s" * 120),
        present(stats(unit="u" * 12, trend="flat"), text="x" * 1000),
    ],
)
def test_answers_at_the_limits_are_accepted(answer):
    Present.model_validate(answer)


@pytest.mark.parametrize(
    ("answer", "problem"),
    [
        (present(table(9)), "blocks.0.table.columns"),
        (present(table(1, 51)), "blocks.0.table.rows"),
        (present(table(title="t" * 121)), "over 120 characters"),
        (present(table(rows=0)), "blocks.0.table.rows"),
        (
            present({**TABLE, "rows": [["South", 1]]}),
            "rows.0 has 2 cells for 3 columns",
        ),
        (
            present({**TABLE, "rows": [["South", "much", 1]]}),
            "rows.0.1 must be a number",
        ),
        (present({**TABLE, "rows": [["South", True, 1]]}), "rows.0.1 must be a number"),
        (
            present(table(rows=0) | {"rows": [[{"html": "<b>"}]]}),
            "must be text, a number",
        ),
        (present(stats(7)), "blocks.0.stats.items"),
        (present(stats(value="many")), "must be a number"),
        (present(stats(unit="u" * 13)), "over 12 characters"),
        (present(stats(unit="%", currency="BRL")), "not both"),
        (present(stats(currency="reais")), "currency"),
        (present(stats(trend="good")), "trend"),
        (present(stats(color="red")), "color"),
        (present(chart("bar", 25)), "at most 24 labels"),
        (present(chart("line", 61)), "at most 60 labels"),
        (present(chart("pie")), "kind"),
        (present(chart(series=7)), "blocks.0.chart.series"),
        (
            present(chart(labels=2, series=1) | {"labels": ["x"]}),
            "2 values for 1 labels",
        ),
        (present(chart(summary="s" * 301)), "over 300 characters"),
        (present(chart(labels=1) | {"labels": ["l" * 61]}), "over 60 characters"),
        (present(chart(), chart(), chart()), "at most 2 charts"),
        (present(*[stats()] * 5), "blocks"),
        (present(*[stats()] * 4, source="s"), "counting the source"),
        (present(text="x" * 1001), "over 1000 characters"),
        (present(text="😀" * 501), "over 1000 characters"),
        (present(text="  "), "text is empty"),
        (present(text="\ud800"), "invalid character"),
        (present(source="s" * 121), "over 120 characters"),
        (present({"type": "image", "url": "https://example.org"}), "blocks.0"),
        (present(html="<script>"), "html"),
        (present(*[table(8, 50) | {"rows": [["ç" * 200] * 8] * 50}] * 2), "too large"),
    ],
)
def test_answers_over_a_limit_name_the_field_and_the_reason(answer, problem):
    with pytest.raises(ValidationError) as error:
        Present.model_validate(answer)
    lines = problems(error.value)
    assert problem in "\n".join(lines)
    assert len(json.dumps(lines)) < 2000


def test_long_cells_are_cut_the_same_way_in_both_forms():
    answer = Present.model_validate(
        present(table(2) | {"rows": [["a" * 300, "😀" * 300]]})
    )
    first, second = answer.surface("s")["createSurface"]["components"][2]["rows"][0]
    assert first == "a" * 199 + "…" and second == "😀" * 99 + "…"
    assert f"{first} | {second}" in answer.body()


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ('{"tool": "list_tools"}', ({"tool": "list_tools"}, False)),
        ('```json\n{"tool": "list_tools"}\n```', ({"tool": "list_tools"}, False)),
        ('\n```\n{"tool": "list_tools"}```\n', ({"tool": "list_tools"}, False)),
        ('{"tool": "present", "text": "Sou', (None, True)),
        ('```json\n{"tool": "present", "te', (None, True)),
        ('{"text": "South", "blocks": [{"ty', (None, True)),
        ('{"tool": "list_tools"} {"tool": "list_tools"}', (None, True)),
        ("South leads.", (None, False)),
        ('{"region": "South"}', (None, False)),
        ("```json\n{}\n```\nis an empty object", (None, False)),
        ("{braces} in a sentence", (None, False)),
    ],
)
def test_reading_what_the_model_returned(text, expected):
    assert read_call(text) == expected


# In a run


@pytest.mark.asyncio
async def test_an_answer_with_data_is_published_next_to_its_text(gateway):
    agent = await gateway.configure()
    script(gateway, f"```json\n{json.dumps(present(TABLE, CHART))}\n```")
    answer = await run(gateway, agent, message())
    surface = answer[UI_KEY]["createSurface"]
    assert surface["components"][2]["rows"][0] == ["South", "48210.5", 57]
    assert answer["body"].startswith("South leads.\n\nBy region\n")
    assert answer["body"].endswith("\n\nAI · OpenRouter (test/model).")
    assert answer["msgtype"] == "m.notice" and not holds_fraction(answer)
    assert answer["m.relates_to"] == {"m.in_reply_to": {"event_id": "$one"}}
    # The client reads the provider and the model from this event.
    _, kind, report = gateway.matrix.sent[-1]
    assert kind == REPORT_EVENT
    assert (report["provider"], report["model"]) == ("openrouter", "test/model")
    assert gateway.matrix.steps == []
    (row,) = await gateway.store.history("helper")
    assert row["status"] == "completed"
    assert "South" not in str(row)


@pytest.mark.asyncio
async def test_only_clients_that_draw_surfaces_get_one(gateway):
    agent = await gateway.configure()
    script(gateway, present())
    answer = await run(gateway, agent, message(draws=False))
    assert UI_KEY not in answer and "South | BRL 48210.5 | 57%" in answer["body"]


@pytest.mark.asyncio
async def test_the_action_is_described_only_when_it_can_be_used(gateway):
    agent = await gateway.configure()
    seen = []

    async def complete(agent, prompt):
        seen.append('"tool": "present"' in agent.system_prompt)
        return Completion(text="Hi")

    gateway.provider.answer = complete
    await run(gateway, agent, message())
    await run(gateway, agent, message("$two", draws=False))
    assert seen == [True, False]


@pytest.mark.asyncio
async def test_an_invalid_answer_goes_back_with_its_problems(gateway, caplog):
    caplog.set_level("DEBUG")
    agent = await gateway.configure()
    script(gateway, present({**TABLE, "rows": [["Secret", "much", 1]]}), present())
    answer = await run(gateway, agent, message())
    assert UI_KEY in answer
    (sent,) = json.loads(gateway.provider.calls[1][1])["tool_history"]
    assert sent["result"]["errors"] == ["blocks.0.table: rows.0.1 must be a number"]
    assert sent["draft"]["blocks"][0]["rows"] == [["Secret", "much", 1]]
    assert "Secret" not in caplog.text and "rows.0.1" not in caplog.text


@pytest.mark.asyncio
async def test_after_two_repairs_the_model_is_told_to_use_plain_text(gateway):
    agent = await gateway.configure()
    bad = present(stats(7))
    script(gateway, bad, bad, bad, "South leads.")
    answer = await run(gateway, agent, message())
    assert UI_KEY not in answer and answer["body"].startswith("South leads.\n\nAI ·")
    histories = [
        json.loads(call[1])["tool_history"] for call in gateway.provider.calls[1:]
    ]
    assert ["plain text" in h[-1]["result"]["errors"][0] for h in histories] == [
        False,
        False,
        True,
    ]
    # Only the last draft is worth repeating, and none once JSON is over.
    assert [sum("draft" in entry for entry in h) for h in histories] == [1, 1, 0]


@pytest.mark.parametrize(
    "cut", ['{"tool": "present", "text": "Sou', '```json\n{"tool": "create_tool", "dra']
)
@pytest.mark.asyncio
async def test_a_call_that_was_cut_off_is_never_posted(gateway, cut):
    agent = await gateway.configure()
    script(gateway, cut, "South leads.")
    answer = await run(gateway, agent, message())
    assert answer["body"].startswith("South leads.")
    assert "cut off" in gateway.provider.calls[1][1]

    gateway.provider.calls.clear()
    script(gateway, cut)
    answer = await run(gateway, agent, message("$two"))
    assert len(gateway.provider.calls) == 4
    assert answer["body"].startswith("The agent could not finish its answer.")


@pytest.mark.asyncio
async def test_repairs_count_against_the_daily_limit(gateway):
    agent = await gateway.configure(daily_request_limit=2)
    script(gateway, present(stats(7)))
    answer = await run(gateway, agent, message())
    assert len(gateway.provider.calls) == 2
    assert "execution budget" in answer["body"] and UI_KEY not in answer


@pytest.mark.asyncio
async def test_a_delegated_answer_reaches_its_parent_as_text(gateway):
    agent = await gateway.configure(delegates=["peer"])
    await gateway.configure(id="peer", matrix_user_id="@peer:test", name="Peer")
    seen = []

    async def complete(agent, prompt):
        if agent.id == "peer":
            assert '"tool": "present"' not in agent.system_prompt
            return Completion(text=json.dumps(present()))
        if "tool_history" not in prompt:
            call = {"tool": "delegate", "agent": "peer", "task": "Compare"}
            return Completion(text=json.dumps(call))
        seen.append(json.loads(prompt)["tool_history"][0]["result"]["answer"])
        return Completion(text="Done.")

    gateway.provider.answer = complete
    answer = await run(gateway, agent, message())
    assert seen[0].startswith("South leads.\n\nBy region\nRegion | Revenue | Share")
    assert UI_KEY not in answer and answer["body"].startswith("Done.")


@pytest.mark.asyncio
async def test_agents_without_autonomous_tools_stay_text_only(gateway):
    agent = await gateway.configure(autonomous_tools=False)
    script(gateway, present())
    answer = await run(gateway, agent, message())
    assert UI_KEY not in answer and answer["body"].startswith('{"tool": "present"')
    assert await status(gateway) == "completed"


@pytest.mark.asyncio
async def test_the_largest_answer_fits_an_encrypted_event(gateway):
    agent = await gateway.configure(model="m" * 128)
    rows = 50
    while True:  # The most rows of the widest text the limits let through.
        largest = present(table(8) | {"rows": [["ç" * 45] * 8] * rows}, text="ç" * 1000)
        try:
            Present.model_validate(largest)
            break
        except ValidationError:
            rows -= 1
    script(gateway, json.dumps(largest, ensure_ascii=False))
    answer = await run(gateway, agent, message())
    size = json_size(answer)
    assert UI_KEY in answer and size > MAX_ANSWER_BYTES * 0.9
    # base64 of the ciphertext, plus room for what the homeserver adds.
    assert size * 4 / 3 + 4096 < 65536

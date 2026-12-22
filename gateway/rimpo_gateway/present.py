"""Answers with tables, figures and charts.

A model returns data as one `present` action. It is checked here against the limits of
rimpo's own catalog, then becomes the surface rimpo draws and the same data as text for
other clients. See "Tables, figures and charts" in docs/agents-outside-gateway.md."""

import json
import math
import re
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    PlainValidator,
    StringConstraints,
    ValidationError,
    model_validator,
)

UI_KEY = "com.rimpo.agent.ui"
CAPABILITIES_KEY = "com.rimpo.agent.ui.capabilities"
UI_VERSION = "1.0"
CATALOG = "urn:rimpo:a2ui:work:1"
# The event of a button that asks the agent something else.
ASK = "ask"

MAX_NUMBER = 10**15
MAX_CELL = 200
MAX_COMPONENTS = 4
MAX_CHARTS = 2
MAX_LABELS = {"bar": 24, "line": 60}
MAX_SURFACE_BYTES = 32 * 1024
# The surface and its text together. Matrix takes events of up to 65,536 bytes, encryption
# makes the content a third longer, and the homeserver adds fields of its own.
MAX_ANSWER_BYTES = 40_000
MAX_PROBLEMS = 6

DECIMAL = re.compile(r"-?\d{1,16}\.\d{1,40}")
CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")

INSTRUCTIONS = (
    " Use a table for comparisons, a chart for trends and plain text otherwise. To show data, "
    'finish with one JSON object {"tool": "present", "text", "blocks", "source"?, "buttons"?}. text is '
    "the main point in up to 1000 characters. blocks has 1 to 4 of "
    '{"type": "table", "title"?, "columns": [{"label", "type"?: "text"|"number", "unit"?, '
    '"currency"?}], "rows": [[cell, ...]]} (8 columns, 50 rows), '
    '{"type": "stats", "items": [{"label", "value": number, "unit"?, "currency"?, "change"?, '
    '"trend"?: "up"|"down"|"flat"}]} (6 items) and '
    '{"type": "chart", "kind": "bar"|"line", "title", "summary", "labels": [text], '
    '"series": [{"label", "values": [number]}], "unit"?, "currency"?} (2 charts, 6 series, '
    "24 labels in a bar chart or 60 in a line chart). Write numbers as JSON numbers without "
    "units or separators, and null for a missing value. currency is an ISO 4217 code. source "
    "says where the data comes from and counts as a block. Never invent numbers: show only "
    "those in the request or in tool results. Keep to the rows that matter, because an "
    "answer over your output limit is cut off. buttons? offers up to 3 useful follow-ups as "
    '{"label", "prompt"} (40 and 200 characters). A tap sends you the prompt alone, without '
    "this answer, so it must say everything needed."
)


def text_size(value: str) -> int:
    """Characters as the client counts them, in UTF-16 units."""
    return len(value) + sum(ord(character) > 0xFFFF for character in value)


def clean(value: str) -> str:
    if any(0xD800 <= ord(character) <= 0xDFFF for character in value):
        raise ValueError("text has an invalid character")
    return CONTROL.sub("", value).strip()


def one_line(value: str) -> str:
    return clean(" ".join(value.split()))


def limited(limit: int, prepare=one_line):
    def check(value: str) -> str:
        value = prepare(value)
        if not value:
            raise ValueError("text is empty")
        if text_size(value) > limit:
            raise ValueError(f"text is over {limit} characters")
        return value

    return AfterValidator(check)


def number(value: object) -> int | str:
    """A whole number, or a fraction as a decimal string: Matrix refuses events that hold
    fractional numbers. Never in exponent notation, and without binary rounding noise."""
    if isinstance(value, bool) or not (
        isinstance(value, (int, float))
        or (isinstance(value, str) and DECIMAL.fullmatch(value))
    ):
        raise ValueError("must be a number")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError("must be a finite number")
    if abs(exact := Decimal(str(value))) > MAX_NUMBER:
        raise ValueError("must be within ±10^15")
    if isinstance(value, int):
        return value
    # 15 significant digits are what a double holds, whatever its size.
    written = f"{Decimal(f'{exact:.14e}'):f}"
    if "." in written:
        written = written.rstrip("0").rstrip(".")
    if "." not in written:
        return int(written)
    if len(written) > 40:
        raise ValueError("has too many decimal places")
    return written


def cell(value: object) -> int | str | bool | None:
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, str):
        value = one_line(value)
        if text_size(value) > MAX_CELL:
            kept = value.encode("utf-16-le")[: 2 * (MAX_CELL - 1)]
            value = kept.decode("utf-16-le", "ignore") + "…"
        return value
    if isinstance(value, (int, float)):
        return number(value)
    raise ValueError("must be text, a number, true, false or null")


def optional_number(value: object) -> int | str | None:
    return None if value is None else number(value)


Number = Annotated[int | str, PlainValidator(number)]
Value = Annotated[int | str | None, PlainValidator(optional_number)]
Cell = Annotated[int | str | bool | None, PlainValidator(cell)]
Label = Annotated[str, limited(60)]
Title = Annotated[str, limited(120)]


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


class Measured(Part):
    unit: Annotated[str, limited(12)] | None = None
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] | None = None

    @model_validator(mode="after")
    def one_measure(self):
        if self.unit and self.currency:
            raise ValueError("use unit or currency, not both")
        return self

    def write(self, value: int | str | bool | None) -> str:
        """A value for the text body."""
        if value is None:
            return "-"
        if isinstance(value, bool):
            return "✓" if value else "✗"
        if self.currency:
            return f"{self.currency} {value}"
        if self.unit:
            return f"{value}{'' if self.unit == '%' else ' '}{self.unit}"
        return str(value)


class Column(Measured):
    label: Label
    type: Literal["text", "number"] = "text"


class Table(Part):
    type: Literal["table"]
    title: Title | None = None
    columns: list[Column] = Field(min_length=1, max_length=8)
    rows: list[list[Cell]] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def rows_fit_columns(self):
        for index, row in enumerate(self.rows):
            if len(row) != len(self.columns):
                raise ValueError(
                    f"rows.{index} has {len(row)} cells for {len(self.columns)} columns"
                )
            for position, column in enumerate(self.columns):
                if column.type == "number":
                    try:
                        optional_number(row[position])
                    except ValueError as error:
                        raise ValueError(f"rows.{index}.{position} {error}") from None
        return self

    def lines(self) -> list[str]:
        return [
            *([self.title] if self.title else []),
            " | ".join(column.label for column in self.columns),
            *(
                " | ".join(
                    (column if column.type == "number" else Measured()).write(value)
                    for column, value in zip(self.columns, row, strict=True)
                )
                for row in self.rows
            ),
        ]


class Stat(Measured):
    label: Label
    value: Number
    change: Label | None = None
    trend: Literal["up", "down", "flat"] | None = None


class Stats(Part):
    type: Literal["stats"]
    items: list[Stat] = Field(min_length=1, max_length=6)

    def lines(self) -> list[str]:
        arrows = {"up": "↑", "down": "↓", "flat": "→", None: ""}
        lines = []
        for item in self.items:
            change = " ".join(filter(None, (arrows[item.trend], item.change)))
            lines.append(
                f"{item.label}: {item.write(item.value)}"
                + (f" ({change})" if change else "")
            )
        return lines


class Series(Part):
    label: Label
    values: list[Value]


class Chart(Measured):
    type: Literal["chart"]
    kind: Literal["bar", "line"]
    title: Title
    summary: Annotated[str, limited(300)]
    labels: list[Label] = Field(min_length=1)
    series: list[Series] = Field(min_length=1, max_length=6)

    @model_validator(mode="after")
    def values_fit_labels(self):
        if len(self.labels) > MAX_LABELS[self.kind]:
            raise ValueError(
                f"a {self.kind} chart has at most {MAX_LABELS[self.kind]} labels"
            )
        for index, series in enumerate(self.series):
            if len(series.values) != len(self.labels):
                raise ValueError(
                    f"series.{index} has {len(series.values)} values for "
                    f"{len(self.labels)} labels"
                )
        return self

    def lines(self) -> list[str]:
        return [
            self.title,
            self.summary,
            " | ".join(["", *(series.label for series in self.series)]).strip(),
            *(
                " | ".join(
                    [label, *(self.write(series.values[i]) for series in self.series)]
                )
                for i, label in enumerate(self.labels)
            ),
        ]


Block = Annotated[Table | Stats | Chart, Field(discriminator="type")]


class Button(Part):
    label: Annotated[str, limited(40)]
    prompt: Annotated[str, limited(200)]


class Present(Part):
    tool: Literal["present"]
    text: Annotated[str, limited(1000, clean)]
    blocks: list[Block] = Field(min_length=1, max_length=MAX_COMPONENTS)
    source: Annotated[str, limited(120)] | None = None
    buttons: list[Button] = Field(default_factory=list, max_length=3)

    @model_validator(mode="after")
    def fits_a_surface(self):
        if len(self.blocks) + bool(self.source) > MAX_COMPONENTS:
            raise ValueError(f"at most {MAX_COMPONENTS} blocks, counting the source")
        if sum(isinstance(block, Chart) for block in self.blocks) > MAX_CHARTS:
            raise ValueError(f"at most {MAX_CHARTS} charts")
        surface = json_size(self.surface("s" * 64))
        if (
            surface > MAX_SURFACE_BYTES
            or surface + json_size(self.body()) > MAX_ANSWER_BYTES
        ):
            raise ValueError("the answer is too large, show fewer rows")
        return self

    def body(self) -> str:
        """The same data as text."""
        parts = [self.text, *("\n".join(block.lines()) for block in self.blocks)]
        if self.source:
            parts.append(f"Source: {self.source}")
        return "\n\n".join(parts)

    def surface(self, surface_id: str) -> dict:
        components = [{"id": "text", "component": "Text", "text": self.text}]
        for index, block in enumerate(self.blocks, 1):
            components.append(
                {
                    "id": f"block{index}",
                    "component": type(block).__name__,
                    **block.model_dump(exclude={"type"}, exclude_none=True),
                }
            )
        if self.source:
            components.append(
                {"id": "source", "component": "Source", "label": self.source}
            )
        if self.buttons:
            asks = [f"ask{index}" for index in range(1, len(self.buttons) + 1)]
            components.append({"id": "asks", "component": "Row", "children": asks})
        root = {
            "id": "root",
            "component": "Column",
            "children": [component["id"] for component in components],
        }
        for index, button in enumerate(self.buttons, 1):
            components += [
                {
                    "id": f"ask{index}",
                    "component": "Button",
                    "child": f"ask{index}_label",
                    "action": {
                        "event": {"name": ASK, "context": {"prompt": button.prompt}}
                    },
                },
                {"id": f"ask{index}_label", "component": "Text", "text": button.label},
            ]
        return {
            "version": UI_VERSION,
            "createSurface": {
                "surfaceId": surface_id,
                "catalogId": CATALOG,
                "components": [root, *components],
            },
        }


def surface_id(execution_id: str) -> str:
    """Ties a surface to the run that published it."""
    return f"answer-{execution_id[:32]}"


def json_size(value: object) -> int:
    return len(json.dumps(value, ensure_ascii=False).encode())


def draws_surfaces(content: dict) -> bool:
    """Whether the client a message came from says it can draw surfaces. Which catalogs it
    knows does not matter: without this one it shows the text, which has the same data."""
    capabilities = content.get(CAPABILITIES_KEY)
    return isinstance(capabilities, dict) and isinstance(
        capabilities.get(UI_VERSION), dict
    )


def problems(error: ValidationError) -> list[str]:
    """What to fix, for the model alone. Field names can be its own words, so this is
    never logged."""
    found = error.errors(include_url=False, include_context=False, include_input=False)
    lines = [
        f"{'.'.join(str(part)[:40] for part in item['loc']) or 'present'}: "
        f"{item['msg'].removeprefix('Value error, ')[:200]}"
        for item in found[:MAX_PROBLEMS]
    ]
    if len(found) > MAX_PROBLEMS:
        lines.append(f"and {len(found) - MAX_PROBLEMS} more")
    return lines


FENCE = re.compile(r"```(?:json)?[ \t]*\n(.*?)(?:\n?```)?", re.DOTALL | re.IGNORECASE)
CALL_FIELD = re.compile(r'"(?:tool|blocks)"\s*:')


def read_call(text: str) -> tuple[dict | None, bool]:
    """The call a model's output holds, if any, and whether it is one that was cut off or
    is not valid JSON."""
    text = text.strip()
    if fenced := FENCE.fullmatch(text):
        text = fenced[1].strip()
    try:
        payload = json.loads(text)
    except (ValueError, RecursionError):
        return None, text.startswith("{") and bool(CALL_FIELD.search(text))
    if isinstance(payload, dict) and "tool" in payload:
        return payload, False
    return None, False

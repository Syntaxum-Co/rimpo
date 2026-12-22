"""Answers a query over a table, in exact decimal arithmetic. Runs in the isolated process."""

from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, datetime
from decimal import ROUND_HALF_EVEN, Decimal, Inexact, localcontext

from .reader import Table
from .values import DATE_FORMATS, NUMBER_FORMATS, Cell, Column, is_empty, native_number

# Enough for a sum of the largest table of the longest numbers. Anything that would round
# raises instead.
PRECISION = 120
QUOTIENT = Decimal("0.000001")
PERCENT = Decimal("0.01")

Result = Decimal | date | datetime | str | bool | None


@dataclass
class Answer:
    columns: list[tuple[str, str]]
    rows: list[list[Result]]
    matched: int
    # Rows or groups before the limit.
    total: int
    notes: list[str]


class Reader:
    """Reads columns the way a query asks, and remembers what could not be read."""

    def __init__(self, table: Table, formats: dict[str, str]):
        self.table = table
        self.formats = formats
        self.notes: dict[str, None] = {}
        for name in formats:
            self.column(name)

    def note(self, text: str):
        self.notes[text] = None

    def column(self, name: str) -> Column:
        column = self.table.column(name)
        if column is None:
            raise ValueError(f"there is no column named {name!r}")
        return column

    def values(self, name: str, kind: str) -> list:
        column = self.column(name)
        chosen = self.formats.get(name)
        known = NUMBER_FORMATS if kind == "number" else DATE_FORMATS
        if chosen is not None and chosen not in known:
            raise ValueError(f"{chosen} is not a {kind} format, for {name!r}")
        if chosen is None and column.ambiguous and column.kind == kind:
            examples = " or ".join(known)
            raise ValueError(
                f"{name!r} is ambiguous: its {kind}s could be {examples}. Ask the person "
                "which one, then set it in formats"
            )
        if chosen:
            self.note(f"{name} was read as {chosen}, as the request says")
        elif column.borrowed_from:
            self.note(
                f"{name} does not show its own format and was read as {column.format}, "
                f"like {column.borrowed_from}"
            )
        elif column.mixed and column.unsettled:
            self.note(
                f"{name} mixes two formats; {column.unsettled} cells that could be either "
                "were not read"
            )
        return column.values(kind, known.get(chosen) if chosen else None)

    def unreadable(self, name: str, kind: str, rows: Iterable[int]):
        """Say how many of these rows have something there that is not a number or date."""
        column, values = self.column(name), self.values(name, kind)
        empty = other = 0
        for row in rows:
            if values[row] is None:
                if is_empty(column.cells[row]):
                    empty += 1
                else:
                    other += 1
        if other:
            self.note(f"{name}: {other} cells are not {kind}s and were left out")
        if empty:
            self.note(f"{name}: {empty} cells are empty and were left out")

    def same_unit(self, name: str, rows: list[int]):
        """Amounts in two currencies do not add up to anything."""
        column = self.column(name)
        if not column.units:
            return
        units = Counter(
            column.cell_unit(row) for row in rows if not is_empty(column.cells[row])
        )
        named = {unit for unit in units if unit}
        if len(named) > 1 or ("%" in named and units[None]):
            raise ValueError(
                f"{name!r} mixes {', '.join(sorted(named))}"
                f"{' and plain numbers' if units[None] else ''}: filter it to one of them, "
                "for example with contains"
            )


def text_of(cell: Cell) -> str:
    if (number := native_number(cell)) is not None:
        return f"{number:f}"
    return "" if is_empty(cell) else " ".join(str(cell).split())


def as_number(value: object) -> Decimal | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return Decimal(repr(value))


def as_date(value: object) -> date | datetime | None:
    try:
        text = str(value)
        return (
            date.fromisoformat(text)
            if len(text) == 10
            else datetime.fromisoformat(text)
        )
    except ValueError:
        return None


def comparable(value: date | datetime) -> datetime:
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    return datetime(value.year, value.month, value.day)  # noqa: DTZ001


COMPARE: dict[str, Callable] = {
    "eq": lambda a, b: a == b,
    "ne": lambda a, b: a != b,
    "gt": lambda a, b: a > b,
    "gte": lambda a, b: a >= b,
    "lt": lambda a, b: a < b,
    "lte": lambda a, b: a <= b,
}


def keep(reader: Reader, rows: list[int], test: dict) -> list[int]:
    name, op, value = test["column"], test["op"], test["value"]
    column = reader.column(name)
    if op in ("empty", "not_empty"):
        return [r for r in rows if is_empty(column.cells[r]) == (op == "empty")]
    if op == "contains":
        wanted = text_of(value).casefold()
        return [r for r in rows if wanted in text_of(column.cells[r]).casefold()]
    wanted = value if op == "in" else [value]
    for kind, convert in (("number", as_number), ("date", as_date)):
        if column.kind != kind:
            continue
        converted = [convert(item) for item in wanted]
        if None in converted:
            if op in ("eq", "ne", "in"):
                break
            raise ValueError(
                f"{name!r} holds {kind}s: compare it with a "
                + ("JSON number" if kind == "number" else "date such as 2026-03-31")
            )
        values = reader.values(name, kind)
        reader.unreadable(name, kind, rows)
        if kind == "date":
            # A day includes all of its hours.
            whole_days = all(type(item) is date for item in converted)
            view = (
                (lambda v: v.date() if isinstance(v, datetime) else v)
                if whole_days
                else comparable
            )
            converted = [view(item) for item in converted]
        else:
            view = lambda v: v
        if op == "in":
            return [
                r
                for r in rows
                if values[r] is not None and view(values[r]) in converted
            ]
        check = COMPARE[op]
        return [
            r
            for r in rows
            if values[r] is not None and check(view(values[r]), converted[0])
        ]
    if op not in ("eq", "ne", "in"):
        raise ValueError(f"{name!r} holds text, which has no order")
    texts = {text_of(item).casefold() for item in wanted}
    if column.kind == "boolean":
        texts = {str(item).casefold() for item in wanted}
    return [
        r
        for r in rows
        if (text_of(column.cells[r]).casefold() in texts) != (op == "ne")
    ]


def grouping(
    reader: Reader, group: dict, rows: list[int]
) -> tuple[tuple[str, str], list]:
    name, by = group["column"], group["by"]
    column = reader.column(name)
    if by:
        values = reader.values(name, "date")
        reader.unreadable(name, "date", rows)
        cut = {"year": 4, "month": 7, "day": 10}[by]
        return (f"{name} ({by})", "text"), [
            None if value is None else value.isoformat()[:cut] for value in values
        ]
    if column.kind in ("number", "date"):
        values = reader.values(name, column.kind)
        # What is not a number is still a group of its own.
        return (name, column.kind), [
            text_of(cell) or None if value is None else value
            for value, cell in zip(values, column.cells, strict=True)
        ]
    return (name, "text"), [text_of(cell) or None for cell in column.cells]


def measure(reader: Reader, spec: dict, table_rows: list[int]):
    """The name and type of a measure, and a function from rows to its value."""
    op, name = spec["op"], spec["column"]
    if name is None:
        return ("count", "number"), lambda rows: Decimal(len(rows))
    column = reader.column(name)
    label = f"{op}({name})"
    if op == "count":
        cells = column.cells
        return (label, "number"), lambda rows: Decimal(
            sum(not is_empty(cells[row]) for row in rows)
        )
    if op == "distinct":
        texts = [text_of(cell) for cell in column.cells]
        return (label, "number"), lambda rows: Decimal(
            len({texts[row] for row in rows if texts[row]})
        )
    kind = "date" if column.kind == "date" and op in ("min", "max") else "number"
    if column.kind != kind and name not in reader.formats:
        raise ValueError(f"{name!r} holds {column.kind}, not {kind}s")
    values = reader.values(name, kind)
    reader.unreadable(name, kind, table_rows)
    if kind == "number":
        reader.same_unit(name, table_rows)

    def of(rows: list[int]) -> list:
        return [values[row] for row in rows if values[row] is not None]

    if op in ("min", "max"):
        pick = min if op == "min" else max
        key = comparable if kind == "date" else None
        return (label, kind), lambda rows: pick(of(rows), key=key, default=None)
    if op == "sum":
        return (label, kind), lambda rows: sum(found) if (found := of(rows)) else None
    if op == "average":
        reader.note(f"{label} is rounded to 6 decimal places")
        return (
            (label, kind),
            lambda rows: (
                divide(sum(found), Decimal(len(found)), QUOTIENT)
                if (found := of(rows))
                else None
            ),
        )
    whole = sum(of(table_rows))
    reader.note(f"{label} is a percentage of {whole:f}, rounded to 2 decimal places")
    return (
        label,
        kind,
    ), lambda rows: divide(sum(of(rows)) * 100, whole, PERCENT) if whole else None


def divide(value: Decimal, by: Decimal, step: Decimal) -> Decimal:
    with localcontext() as context:
        context.traps[Inexact] = False
        return (value / by).quantize(step, ROUND_HALF_EVEN)


def order(value: Result) -> tuple:
    """The caller puts last what is empty, or text among numbers or dates."""
    if isinstance(value, bool):
        return (0, Decimal(value))
    if isinstance(value, Decimal):
        return (0, value)
    if isinstance(value, date):
        return (1, comparable(value))
    return (2, str(value).casefold())


def sort(
    answer_columns: list[tuple[str, str]], rows: list[list[Result]], by: list[dict]
):
    names = [name for name, _ in answer_columns]
    for item in reversed(by):
        if item["by"] not in names:
            raise ValueError(f"sort by one of the result's columns: {', '.join(names)}")
        index = names.index(item["by"])
        rows.sort(key=lambda row: order(row[index]), reverse=item["descending"])
        typed = answer_columns[index][1] != "text"
        rows.sort(
            key=lambda row: (
                row[index] is None or (typed and isinstance(row[index], str))
            )
        )


def run(table: Table, query: dict, limit: int) -> Answer:
    with localcontext() as context:
        context.prec = PRECISION
        context.traps[Inexact] = True
        return answer(table, query, limit)


def answer(table: Table, query: dict, limit: int) -> Answer:
    reader = Reader(table, query["formats"])
    rows = list(range(table.rows))
    for test in query["filters"]:
        rows = keep(reader, rows, test)
    if query["group_by"] or query["measures"]:
        measures = [
            measure(reader, spec, rows)
            for spec in query["measures"] or [{"op": "count", "column": None}]
        ]
        groups = [grouping(reader, group, rows) for group in query["group_by"]]
        columns = [heading for heading, _ in groups] + [
            heading for heading, _ in measures
        ]
        if len({name for name, _ in columns}) != len(columns):
            raise ValueError("the same group or measure is there twice")
        members: dict[tuple, list[int]] = {}
        for row in rows:
            members.setdefault(tuple(keys[row] for _, keys in groups), []).append(row)
        if not groups:
            members = {(): rows}
        found = [
            [*key, *(compute(group) for _, compute in measures)]
            for key, group in members.items()
        ]
        if groups and not query["sort"]:
            sort(
                columns,
                found,
                [
                    {"by": name, "descending": False}
                    for name, _ in columns[: len(groups)]
                ],
            )
    else:
        chosen = [
            reader.column(name)
            for name in query["columns"] or [c.name for c in table.columns]
        ]
        if len({column.name for column in chosen}) != len(chosen):
            raise ValueError("the same column is there twice")
        columns, cells = [], []
        for column in chosen:
            kind = column.kind if column.kind in ("number", "date") else "text"
            if (
                kind != "text"
                and column.ambiguous
                and column.name not in reader.formats
            ):
                # Shown as written, which needs no decision.
                kind = "text"
                reader.note(f"{column.name} is ambiguous and is shown as written")
            columns.append((column.name, kind))
            values = (
                column.cells if kind == "text" else reader.values(column.name, kind)
            )
            cells.append((values, column.cells))
        found = [
            [
                (text_of(raw[row]) or None)
                if values[row] is None or values is raw
                else values[row]
                for values, raw in cells
            ]
            for row in rows
        ]
    sort(columns, found, query["sort"])
    return Answer(columns, found[:limit], len(rows), len(found), list(reader.notes))


def written(value: Result) -> int | str | None:
    """A value for JSON. A fraction is text, because a JSON number would lose digits."""
    if isinstance(value, Decimal):
        if value == value.to_integral():
            return int(value)
        return f"{value:f}".rstrip("0")
    if isinstance(value, datetime):
        return value.isoformat(sep=" ", timespec="minutes")
    if isinstance(value, date):
        return value.isoformat()
    return value

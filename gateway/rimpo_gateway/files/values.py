"""Reading numbers and dates written as text, without guessing.

`1.234` is one thousand in Brazil and a little over one in the United States, and
`03/04/2026` is a day in April or in March. Each text is read in every way it allows. A
column settles it if one of its cells allows only one way, and otherwise stays ambiguous."""

import re
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Literal

Cell = str | int | float | bool | date | datetime | time | timedelta | None
Mark = Literal[",", "."]
Order = Literal["dmy", "mdy"]
Kind = Literal["number", "date", "boolean", "text", "empty"]

NUMBER_FORMATS: dict[str, Mark] = {"1.234,56": ",", "1,234.56": "."}
DATE_FORMATS: dict[str, Order] = {"dd/mm/yyyy": "dmy", "mm/dd/yyyy": "mdy"}

MAX_DIGITS = 40
CURRENCIES = {
    "R$": "BRL",
    "US$": "USD",
    "U$": "USD",
    "$": "$",
    "€": "EUR",
    "£": "GBP",
    "¥": "¥",
    **{code: code for code in ("BRL", "USD", "EUR", "GBP", "JPY", "CHF", "CAD")},
}
CURRENCY = "|".join(re.escape(symbol) for symbol in sorted(CURRENCIES, key=len)[::-1])
WRAPPED = re.compile(
    rf"(?P<before>[-+]?)\s*(?P<prefix>{CURRENCY})?\s*(?P<sign>[-+]?)\s*"
    rf"(?P<digits>\d[\d.,' ]*?(?:[eE][-+]\d{{1,2}})?)\s*(?P<percent>%)?\s*(?P<suffix>{CURRENCY})?"
    r"(?P<after>-?)",
    re.ASCII,
)
GROUPED = {
    ",": re.compile(r"([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,(\d+))?", re.ASCII),
    ".": re.compile(r"([1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.(\d+))?", re.ASCII),
}
SPACED = re.compile(r"[1-9]\d{0,2}(?:[ ']\d{3})+(?![\d ' ])", re.ASCII)
DIGIT = re.compile(r"\d", re.ASCII)
SPACES = str.maketrans({"\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u2212": "-"})
ISO_DATE = re.compile(
    r"(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?",
    re.ASCII,
)
DAY_DATE = re.compile(
    r"(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))?)?",
    re.ASCII,
)


@dataclass(slots=True)
class Reading:
    """What a text can mean, by decimal mark or by order of day and month."""

    options: dict
    unit: str | None = None

    @property
    def clear(self) -> bool:
        return len(set(self.options.values())) == 1


def read_number(text: str) -> Reading | None:
    # Most cells are one of these two, and need no closer look.
    if text.isascii() and text.isdigit() and text[0] != "0" and len(text) <= MAX_DIGITS:
        value = Decimal(text)
        return Reading({",": value, ".": value})
    if not DIGIT.search(text):
        return None
    text = text.translate(SPACES).strip()
    negative = text.startswith("(") and text.endswith(")")
    if negative:
        text = text[1:-1].strip()
    match = WRAPPED.fullmatch(text)
    if match is None or (match["prefix"] and match["suffix"]):
        return None
    if sum(match[part] != "" for part in ("before", "sign", "after")) + negative > 1:
        return None
    negative = negative or "-" in match["before"] + match["sign"] + match["after"]
    digits, _, exponent = match["digits"].upper().partition("E")
    if spaced := SPACED.match(digits):
        digits = re.sub("[ ']", "", spaced[0]) + digits[spaced.end() :]
    if len(digits) > MAX_DIGITS:
        return None
    # A code such as 00123, not an amount.
    if re.fullmatch(r"0\d+", digits):
        return None
    options = {}
    for mark, pattern in GROUPED.items():
        if found := pattern.fullmatch(digits):
            whole = re.sub(r"\D", "", found[1])
            value = Decimal(f"{whole}.{found[2] or 0}E{exponent or 0}")
            value = value if exponent or found[2] else Decimal(whole)
            options[mark] = -value if negative else value
    if not options:
        return None
    symbol = match["prefix"] or match["suffix"]
    unit = "%" if match["percent"] else CURRENCIES.get(symbol) if symbol else None
    return Reading(options, unit)


def read_date(text: str) -> Reading | None:
    text = text.strip()
    if not text[:1].isdigit():
        return None
    try:
        if match := ISO_DATE.fullmatch(text):
            value = moment(match[1], match[2], match[3], match.groups()[3:])
            return Reading({"dmy": value, "mdy": value})
    except ValueError:
        return None
    match = DAY_DATE.fullmatch(text)
    if match is None:
        return None
    first, second, year = match[1], match[3], match[4]
    if len(year) == 2:
        year = f"{'20' if int(year) < 70 else '19'}{year}"
    options = {}
    # Dots are only used for day first.
    orders = {"dmy": (second, first)} | (
        {} if match[2] == "." else {"mdy": (first, second)}
    )
    for order, (month, day) in orders.items():
        try:
            options[order] = moment(year, month, day, match.groups()[4:])
        except ValueError:
            pass
    return Reading(options) if options else None


def moment(year: str, month: str, day: str, clock: tuple) -> date | datetime:
    if clock[0] is None:
        return date(int(year), int(month), int(day))
    # A file says no time zone.
    return datetime(  # noqa: DTZ001
        int(year), int(month), int(day), *(int(part or 0) for part in clock)
    )


def native_number(value: Cell) -> Decimal | None:
    """A number stored as one. A spreadsheet keeps binary fractions; this is the shortest
    decimal that means the same one, which is what people typed."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    exact = Decimal(repr(value))
    if not exact.is_finite():
        return None
    return exact.quantize(Decimal(1)) if exact == exact.to_integral() else exact


def is_empty(value: Cell) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


@dataclass
class Column:
    """One column's cells and how to read them."""

    name: str
    cells: list[Cell]
    kind: Kind = "text"
    empty: int = 0
    # Cells that are neither empty nor of the column's kind.
    other: int = 0
    # Ways to read its texts that at least one cell settles, and cells that none settles.
    settled: set[str] = field(default_factory=set)
    unsettled: int = 0
    reading: str | None = None
    # The column whose format this one was read with, having none of its own.
    borrowed_from: str | None = None
    units: set[str] = field(default_factory=set)
    short_years: bool = False
    parsed: dict = field(default_factory=dict)

    def profile(self):
        """Decide what the column holds, from all of its cells."""
        numbers, dates, booleans = 0, 0, 0
        ways: dict[str, tuple[set, list]] = {
            "number": (set(), [0]),
            "date": (set(), [0]),
        }
        for value in self.cells:
            if is_empty(value):
                self.empty += 1
            elif isinstance(value, bool):
                booleans += 1
            elif isinstance(value, (int, float)):
                numbers += 1
            elif isinstance(value, date):
                dates += 1
            elif isinstance(value, str):
                kind = "number"
                reading = read_number(value)
                if reading is None:
                    kind = "date"
                    reading = read_date(value)
                if reading is None:
                    continue
                if kind == "number":
                    numbers += 1
                    if reading.unit:
                        self.units.add(reading.unit)
                else:
                    dates += 1
                    self.short_years |= bool(
                        re.match(r"\d{1,2}\D\d{1,2}\D\d{2}(?!\d)", value.strip())
                    )
                settled, unsettled = ways[kind]
                if len(reading.options) == 1:
                    settled.update(reading.options)
                elif not reading.clear:
                    unsettled[0] += 1
        filled = len(self.cells) - self.empty
        if not filled:
            self.kind = "empty"
        elif numbers * 2 > filled:
            self.kind, self.other = "number", filled - numbers
        elif dates * 2 > filled:
            self.kind, self.other = "date", filled - dates
        elif booleans * 2 > filled:
            self.kind, self.other = "boolean", filled - booleans
        if self.kind in ways:
            self.settled, (self.unsettled,) = ways[self.kind]
            if len(self.settled) == 1:
                (self.reading,) = self.settled
        if self.kind != "number":
            self.units = set()

    @property
    def ambiguous(self) -> bool:
        return self.unsettled > 0 and self.reading is None and not self.mixed

    @property
    def mixed(self) -> bool:
        """Written in two formats. Each cell that allows only one is still clear."""
        return len(self.settled) > 1

    @property
    def format(self) -> str | None:
        formats = NUMBER_FORMATS if self.kind == "number" else DATE_FORMATS
        return next(
            (name for name, way in formats.items() if way == self.reading), None
        )

    def values(self, kind: Kind, reading: str | None = None) -> list:
        """Every cell as a `Decimal` or a date, or None where it is not one."""
        reading = reading or self.reading
        key = (kind, reading)
        if key not in self.parsed:
            read = read_number if kind == "number" else read_date
            values = []
            for cell in self.cells:
                value = None
                if kind == "number" and not isinstance(cell, str):
                    value = native_number(cell)
                elif kind == "date" and isinstance(cell, date):
                    value = cell
                elif isinstance(cell, str) and (found := read(cell)):
                    if found.clear:
                        (value,) = set(found.options.values())
                    elif reading:
                        value = found.options.get(reading)
                    if reading and reading not in found.options and not self.mixed:
                        value = None
                values.append(value)
            self.parsed[key] = values
        return self.parsed[key]

    def cell_unit(self, index: int) -> str | None:
        cell = self.cells[index]
        found = read_number(cell) if isinstance(cell, str) else None
        return found.unit if found else None

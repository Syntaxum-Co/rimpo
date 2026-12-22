"""From a file's bytes to a table. Runs only in the isolated process.

The errors are for the model and the person. None of them quotes the file, except for the
names of its sheets and columns."""

import csv
import io
import re
import zipfile
import zlib
from collections import Counter
from dataclasses import dataclass, field

from python_calamine import (
    CalamineError,
    CalamineWorkbook,
    SheetTypeEnum,
    SheetVisibleEnum,
)

from .refusals import FileRefused
from .values import Cell, Column, is_empty, read_date, read_number

MAX_ROWS = 100_000
MAX_COLUMNS = 200
MAX_CELLS = 2_000_000
MAX_SHEETS = 50
MAX_NAME = 80
# An XLSX file is a ZIP archive, so what matters is its size once opened.
MAX_UNPACKED = 100 * 1024 * 1024
MAX_ENTRIES = 1000
CHUNK = 1024 * 1024
DELIMITERS = ";\t|,"
HEADER_SEARCH = 30
YEARS = range(1900, 2101)
FORMULA = re.compile(rb"<(?:\w+:)?f[ >/]")
# A formula followed by the end of its cell: no program has saved its value.
UNSAVED = re.compile(rb"(?:</(?:\w+:)?f>|<(?:\w+:)?f(?: [^<>]*)?/>)\s*</(?:\w+:)?c>")
TOTAL = re.compile(r"\s*(sub)?(total|totais|totales)\b", re.IGNORECASE)


@dataclass
class Table:
    columns: list[Column]
    rows: int
    notes: list[str] = field(default_factory=list)

    def column(self, name: str) -> Column | None:
        return next((column for column in self.columns if column.name == name), None)


@dataclass
class CsvStyle:
    """How the person's own file is written, to write theirs the same way."""

    delimiter: str = ","
    decimal: str = "."


class Workbook:
    """The sheets of a file. One is in memory at a time."""

    def __init__(self, data: bytes):
        self.style = CsvStyle()
        self.notes: list[str] = []
        self.loaded: tuple[str, Table] | None = None
        self.book: CalamineWorkbook | None = None
        self.hidden: set[str] = set()
        if data.startswith(b"PK"):
            self.kind = "xlsx"
            self.open_xlsx(data)
        elif data.startswith(b"\xd0\xcf\x11\xe0"):
            # The container of old Excel files and of ones with a password.
            raise FileRefused("protected_or_old")
        else:
            self.kind = "csv"
            self.sheets = ["CSV"]
            self.loaded = ("CSV", self.read_csv(data))

    def open_xlsx(self, data: bytes):
        self.check_archive(data)
        try:
            self.book = CalamineWorkbook.from_filelike(io.BytesIO(data))
            sheets = [
                sheet
                for sheet in self.book.sheets_metadata
                if sheet.typ is SheetTypeEnum.WorkSheet
            ]
        except (CalamineError, OSError, ValueError):
            raise FileRefused("unreadable") from None
        if len(sheets) > MAX_SHEETS:
            raise FileRefused("too_large")
        self.sheets = [sheet.name for sheet in sheets]
        self.hidden = {
            sheet.name
            for sheet in sheets
            if sheet.visible is not SheetVisibleEnum.Visible
        }
        if not self.sheets:
            raise FileRefused("empty")

    def check_archive(self, data: bytes):
        """Unpack everything once, counting, before a parser sees it. The sizes an archive
        states about itself are not believed."""
        formulas = unsaved = unpacked = 0
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                entries = archive.infolist()
                names = [entry.filename for entry in entries]
                if len(entries) > MAX_ENTRIES or len(set(names)) != len(names):
                    raise FileRefused("too_large")
                if "xl/workbook.xml" not in names:
                    raise FileRefused("unsupported")
                if sum(entry.file_size for entry in entries) > MAX_UNPACKED:
                    raise FileRefused("too_large")
                for entry in entries:
                    if entry.flag_bits & 1:
                        raise FileRefused("protected_or_old")
                    is_sheet = entry.filename.startswith("xl/worksheets/")
                    tail = b""
                    with archive.open(entry) as stream:
                        while chunk := stream.read(CHUNK):
                            unpacked += len(chunk)
                            if unpacked > MAX_UNPACKED:
                                raise FileRefused("too_large")
                            if is_sheet:
                                text = tail + chunk
                                # Whole tags only: the rest waits for the next chunk.
                                cut = text.rfind(b"<c ") if len(chunk) == CHUNK else -1
                                text, tail = (
                                    (text[:cut], text[cut:]) if cut > 0 else (text, b"")
                                )
                                formulas += len(FORMULA.findall(text))
                                unsaved += len(UNSAVED.findall(text))
        except (
            zipfile.BadZipFile,
            zipfile.LargeZipFile,
            zlib.error,
            NotImplementedError,
            EOFError,
            OSError,
        ):
            raise FileRefused("unreadable") from None
        if formulas:
            self.notes.append(
                f"the file has {formulas} formulas; they were not calculated, their values "
                "are the ones last saved in the file"
            )
        if unsaved:
            self.notes.append(
                f"{unsaved} formulas have no saved value and count as empty cells"
            )

    def sheet(self, name: str | None) -> tuple[str, Table]:
        if name is None:
            if self.loaded:
                return self.loaded
            for candidate in self.sheets:
                name, table = self.sheet(candidate)
                if table.rows:
                    return name, table
            raise FileRefused("empty")
        if name not in self.sheets:
            raise ValueError("there is no sheet with that name")
        if not self.loaded or self.loaded[0] != name:
            self.loaded = None
            self.loaded = (name, self.read_sheet(name))
        return self.loaded

    def read_sheet(self, name: str) -> Table:
        assert self.book
        try:
            sheet = self.book.get_sheet_by_name(name)
            check_size(sheet.height, sheet.width)
            rows = sheet.to_python(skip_empty_area=True)
        except (CalamineError, OSError):
            raise FileRefused("unreadable") from None
        first_row = sheet.start[0] if sheet.start else 0
        return build(rows, first_row)

    def read_csv(self, data: bytes) -> Table:
        text, notes = decode(data)
        delimiter, text = find_delimiter(text)
        self.style.delimiter = delimiter
        rows: list[list[str]] = []
        cells = 0
        try:
            reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
            for row in reader:
                cells += len(row)
                # A few more than the limit, for a title and empty lines.
                if len(rows) > MAX_ROWS + HEADER_SEARCH or cells > MAX_CELLS:
                    raise FileRefused("too_large")
                if len(row) > MAX_COLUMNS:
                    raise FileRefused("too_large")
                rows.append(row)
        except csv.Error:
            raise FileRefused("unreadable") from None
        table = build(rows, 0)
        table.notes[:0] = notes
        if any(
            column.kind == "number" and column.reading == ","
            for column in table.columns
        ):
            self.style.decimal = ","
        if not table.columns:
            raise FileRefused("empty")
        return table


def check_size(rows: int, columns: int):
    if (
        rows > MAX_ROWS + HEADER_SEARCH
        or columns > MAX_COLUMNS
        or rows * columns > MAX_CELLS
    ):
        raise FileRefused("too_large")


def decode(data: bytes) -> tuple[str, list[str]]:
    for mark, encoding in (
        (b"\xef\xbb\xbf", "utf-8-sig"),
        (b"\xff\xfe", "utf-16"),
        (b"\xfe\xff", "utf-16"),
    ):
        if data.startswith(mark):
            break
    else:
        encoding = "utf-8"
    notes = []
    try:
        text = data.decode(encoding)
    except UnicodeDecodeError:
        if encoding != "utf-8":
            raise FileRefused("unreadable") from None
        try:
            text = data.decode("cp1252")
        except UnicodeDecodeError:
            raise FileRefused("unreadable") from None
        notes.append("the text is not UTF-8 and was read as Windows-1252")
    # No text file has these. A picture or a PDF does.
    if "\0" in text or text.startswith("%PDF") or "\x03" in text or "\x04" in text:
        raise FileRefused("unsupported")
    return text, notes


def find_delimiter(text: str) -> tuple[str, str]:
    """The separator that gives the first lines the same number of cells. A comma comes
    last, because it is also a decimal mark."""
    first, _, rest = text.partition("\n")
    # Excel writes this line for itself.
    if (named := re.fullmatch(r"sep=(.)\r?", first)) and named[1] in DELIMITERS:
        return named[1], rest
    best, best_score = ",", 0.0
    for delimiter in DELIMITERS:
        widths = Counter()
        try:
            reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
            for row in reader:
                if row:
                    widths[len(row)] += 1
                if widths.total() >= 50:
                    break
        except csv.Error:
            continue
        shared = {width: count for width, count in widths.items() if width > 1}
        if not shared:
            continue
        score = max(shared.values()) / widths.total()
        if score > best_score + 0.1:
            best, best_score = delimiter, score
    return best, text


def filled(row: list[Cell]) -> int:
    return sum(not is_empty(value) for value in row)


def looks_like_data(row: list[Cell]) -> bool:
    """Whether a row holds values rather than names. A year can be a name."""
    values = [value for value in row if not is_empty(value)]
    return sum(map(is_value, values)) * 2 > len(values)


def is_value(cell: Cell) -> bool:
    if not isinstance(cell, str):
        return not (isinstance(cell, (int, float)) and cell in YEARS)
    if found := read_number(cell):
        return not (found.clear and found.options.popitem()[1] in YEARS)
    return read_date(cell) is not None


def column_name(index: int) -> str:
    letters = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return f"Column {letters}"


def tidy(value: Cell) -> str:
    text = "" if value is None else str(value)
    text = "".join(c if c.isprintable() else " " for c in text)
    return " ".join(text.split())[:MAX_NAME]


def build(rows: list[list[Cell]], first_row: int) -> Table:
    """A table from rows of cells: find its header, name its columns and profile them."""
    notes = []
    width = max((filled(row) for row in rows[:HEADER_SEARCH]), default=0)
    if not width:
        return Table([], 0)
    # A title above the table fills one cell or two, not half of the columns.
    header = next(i for i, row in enumerate(rows) if filled(row) * 2 >= width)
    skipped = sum(filled(row) > 0 for row in rows[:header])
    if skipped:
        notes.append(f"{skipped} rows above the header row were left out")
    if looks_like_data(rows[header]):
        names: list[Cell] = []
        body = rows[header:]
        notes.append(
            f"row {first_row + header + 1} already holds values, so the columns have no "
            "names of their own and are called Column A, Column B and so on"
        )
    else:
        names = rows[header]
        body = rows[header + 1 :]
    expected = len(names) or max(map(len, body))
    body = [row for row in body if filled(row)]
    if len(body) > MAX_ROWS:
        raise FileRefused("too_large")
    uneven = sum(
        len(row) < expected or filled(row[expected:]) > 0 for row in body if row
    )
    if uneven:
        notes.append(
            f"{uneven} rows do not have as many cells as the header, so their values may "
            "be in the wrong column"
        )
    total = max([len(names), *map(len, body)], default=0)
    check_size(len(body), total)
    columns, seen = [], set()
    for index in range(total):
        cells = [row[index] if index < len(row) else None for row in body]
        name = tidy(names[index]) if index < len(names) else ""
        if not name and all(map(is_empty, cells)):
            continue
        base = name = name or column_name(index)
        copy = 2
        while name in seen:
            name = f"{base} ({copy})"
            copy += 1
        seen.add(name)
        column = Column(name, cells)
        column.profile()
        columns.append(column)
    borrow_formats(columns)
    totals = sum(
        isinstance(value := next((v for v in row if not is_empty(v)), None), str)
        and bool(TOTAL.match(value))
        for row in body
    )
    if totals:
        notes.append(
            f"{totals} rows start with a word such as Total and count like any other row; "
            "filter them out to avoid adding things up twice"
        )
    return Table(columns, len(body), notes)


def borrow_formats(columns: list[Column]):
    """A column that never settles its format takes the one the rest of the sheet agrees
    on, and says so. With no other column to go by, or two that disagree, it stays open."""
    for kind in ("number", "date"):
        ways = {
            way for column in columns if column.kind == kind for way in column.settled
        }
        if len(ways) != 1:
            continue
        source = next(c for c in columns if c.kind == kind and c.settled)
        for column in columns:
            if column.kind == kind and column.ambiguous:
                (column.reading,) = ways
                column.borrowed_from = source.name

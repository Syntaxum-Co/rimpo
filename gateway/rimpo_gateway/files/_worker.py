"""The isolated process that holds one file. It reads requests from stdin, answers on
stdout, and can open nothing else: no file, no connection and no other process."""

import json
import resource
import sys
from pathlib import Path

# Started with -I, so nothing in the environment or the current directory is imported.
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from rimpo_gateway.files.compute import run, text_of, written
from rimpo_gateway.files.reader import Table, Workbook
from rimpo_gateway.files.refusals import FileRefused
from rimpo_gateway.files.writer import write

MEMORY = 1024 * 1024 * 1024
CPU_SECONDS = 40
MAX_SHOWN_CELL = 100
SAMPLE_ROWS = 5
SAMPLE_CELL = 60
MAX_DESCRIBED_COLUMNS = 60
MAX_DESCRIPTION = 5000
MAX_ANSWER = 5000
# A query for every row and column.
EVERYTHING = {
    "filters": [],
    "group_by": [],
    "measures": [],
    "columns": [],
    "sort": [],
    "formats": {},
}


def rehearse():
    """Python and the libraries load some of their own files on first use, which is too
    late once confined. Write and read one small file of each kind first."""
    for encoding in ("utf-8-sig", "utf-16", "cp1252"):
        book = Workbook("á;b\n1,5;03/04/2026\n".encode(encoding))
    for kind in ("csv", "xlsx"):
        answer = run(book.sheet(None)[1], EVERYTHING, SAMPLE_ROWS)
        describe(Workbook(write(answer, kind, book.style)), None)


def confine():
    """Give up everything but the open pipes. Limits of zero cannot be raised again."""
    rehearse()
    resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
    resource.setrlimit(resource.RLIMIT_CPU, (CPU_SECONDS, CPU_SECONDS))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))
    # No new descriptor: neither a file nor a socket.
    resource.setrlimit(resource.RLIMIT_NOFILE, (0, 0))


def size(value: object) -> int:
    return len(json.dumps(value).encode())


def shorten(value: object, limit: int) -> object:
    if isinstance(value, str) and len(value) > limit:
        return value[: limit - 1] + "…"
    return value


def describe(book: Workbook, name: str | None) -> dict:
    name, table = book.sheet(name)
    columns = []
    for column in table.columns[:MAX_DESCRIBED_COLUMNS]:
        entry: dict = {"name": column.name, "type": column.kind}
        if column.kind in ("number", "date"):
            if column.ambiguous:
                entry["ambiguous"] = (
                    "1.234,56 or 1,234.56"
                    if column.kind == "number"
                    else "dd/mm/yyyy or mm/dd/yyyy"
                )
            elif column.mixed:
                entry["format"] = "mixed"
            elif column.format:
                entry["format"] = column.format
            if column.borrowed_from:
                entry["format_taken_from"] = column.borrowed_from
            if column.other:
                entry["other_cells"] = column.other
        if column.units:
            entry["units"] = sorted(column.units)
        if column.short_years:
            entry["note"] = "years have two digits: 70 to 99 were read as 19xx"
        if column.empty and column.kind != "empty":
            entry["empty_cells"] = column.empty
        columns.append(entry)
    described = {
        "rows": table.rows,
        "columns": columns,
        "sample": sample(table, len(columns)),
        "notes": [*book.notes, *table.notes],
    }
    if len(table.columns) > len(columns):
        described["notes"].append(
            f"only the first {len(columns)} of {len(table.columns)} columns are listed"
        )
    if book.kind == "xlsx":
        described["sheet"] = name
        described["sheets"] = [
            {"name": sheet, "hidden": True} if sheet in book.hidden else {"name": sheet}
            for sheet in book.sheets
        ]
    while size(described) > MAX_DESCRIPTION and described["sample"]:
        described["sample"].pop()
    while size(described) > MAX_DESCRIPTION and len(columns) > 1:
        columns.pop()
        described["columns_left_out"] = len(table.columns) - len(columns)
    return described


def sample(table: Table, columns: int) -> list[list]:
    """The first rows, as they are written in the file."""
    return [
        [
            shorten(text_of(column.cells[row]) or None, SAMPLE_CELL)
            for column in table.columns[:columns]
        ]
        for row in range(min(SAMPLE_ROWS, table.rows))
    ]


def ask(book: Workbook, query: dict, limit: int) -> dict:
    _, table = book.sheet(query["sheet"])
    answer = run(table, query, min(query["limit"] or limit, limit))
    rows = [
        [shorten(written(value), MAX_SHOWN_CELL) for value in row]
        for row in answer.rows
    ]
    result = {
        "columns": [{"name": name, "type": kind} for name, kind in answer.columns],
        "rows": rows,
        "matched_rows": answer.matched,
        "notes": answer.notes,
    }
    while size(result) > MAX_ANSWER and rows:
        rows.pop()
    if len(rows) < answer.total:
        result["notes"] = [
            *answer.notes,
            f"these are {len(rows)} of {answer.total} result rows",
        ]
    return result


def export(book: Workbook, query: dict, kind: str, limit: int) -> tuple[dict, bytes]:
    _, table = book.sheet(query["sheet"])
    answer = run(table, query, min(query["limit"] or limit, limit))
    return {"rows": len(answer.rows), "notes": answer.notes}, write(
        answer, kind, book.style
    )


def reply(message: dict, data: bytes = b""):
    sys.stdout.buffer.write(json.dumps({**message, "size": len(data)}).encode() + b"\n")
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def main():
    confine()
    book: Workbook | None = None
    while line := sys.stdin.buffer.readline():
        request = json.loads(line)
        data = b""
        try:
            if request["op"] == "open":
                book = Workbook(sys.stdin.buffer.read(request["size"]))
                result = describe(book, None)
            elif book is None:
                raise FileRefused("unreadable")
            elif request["op"] == "describe":
                result = describe(book, request["sheet"])
            elif request["op"] == "query":
                result = ask(book, request["query"], request["limit"])
            else:
                result, data = export(
                    book, request["query"], request["format"], request["limit"]
                )
            message = {"ok": result}
        except FileRefused as error:
            message = {"refused": error.code}
        except ValueError as error:
            message = {"error": str(error)[:500]}
        reply(message, data)


if __name__ == "__main__":
    try:
        main()
    except BaseException:  # noqa: BLE001
        # Messages may hold what the file says. The other end sees the process stop.
        sys.exit(1)

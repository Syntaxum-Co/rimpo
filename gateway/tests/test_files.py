"""What the isolated process makes of a file: reading, refusing and computing."""

import csv
import io
import json
import struct
import time
import zipfile
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

import pytest
import xlsxwriter
from pydantic import ValidationError
from python_calamine import CalamineWorkbook

from rimpo_gateway.files.process import FileProcess
from rimpo_gateway.files.query import Query, SendFile
from rimpo_gateway.files.refusals import REFUSALS, FileRefused, explain
from rimpo_gateway.files.request import file_name
from rimpo_gateway.files.values import read_date, read_number

pytestmark = pytest.mark.asyncio

SALES = (
    "Data;Cidade;Valor;Pedidos\r\n"
    "03/04/2026;São Paulo;R$ 1.234,56;3\r\n"
    "25/04/2026;Olinda;R$ 0,10;1\r\n"
    "02/05/2026;São Paulo;(R$ 34,56);2\r\n"
    "31/05/2026;Recife;a combinar;\r\n"
    "31/05/2026;recife;R$ 0,20;4\r\n"
).encode("cp1252")


def book(*sheets, **options) -> bytes:
    """An XLSX file from (name, rows) pairs. A callable cell writes itself."""
    output = io.BytesIO()
    with xlsxwriter.Workbook(output, {"in_memory": True, **options}) as workbook:
        for name, rows in sheets:
            sheet = workbook.add_worksheet(name)
            for r, row in enumerate(rows):
                for c, value in enumerate(row):
                    if callable(value):
                        value(workbook, sheet, r, c)
                    elif value is not None:
                        sheet.write(r, c, value)
    return output.getvalue()


def rezip(data: bytes, change) -> bytes:
    """The same archive with its files changed by `change(name, content)`."""
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as old, zipfile.ZipFile(output, "w") as new:
        for name in old.namelist():
            content = change(name, old.read(name))
            if content is not None:
                new.writestr(name, content, zipfile.ZIP_DEFLATED)
    return output.getvalue()


class Opened:
    def __init__(self, data):
        self.data = data

    async def __aenter__(self):
        self.process = await FileProcess.open(self.data)
        return self

    async def __aexit__(self, *_):
        await self.process.close()

    @property
    def described(self):
        return self.process.description

    def column(self, name):
        return next(c for c in self.described["columns"] if c["name"] == name)

    async def ask(self, **query):
        return await self.process.query(Query.model_validate(query))

    async def figure(self, op, column, **query):
        answer = await self.ask(measures=[{"op": op, "column": column}], **query)
        return answer["rows"][0][0]


async def refusal(data) -> str:
    with pytest.raises(FileRefused) as error:
        await FileProcess.open(data)
    return error.value.code


@pytest.mark.parametrize(
    ("text", "comma", "point"),
    [
        ("1.234,56", "1234.56", None),
        ("1,234.56", None, "1234.56"),
        ("1.234", "1234", "1.234"),
        ("1,234", "1.234", "1234"),
        ("1.234.567", "1234567", None),
        ("0.123", None, "0.123"),
        ("1234,5", "1234.5", None),
        ("R$ -1.234,56", "-1234.56", None),
        ("-R$ 10", "-10", "-10"),
        ("(10,00)", "-10.00", None),
        ("12,5 %", "12.5", None),
        ("1 234,56", "1234.56", None),
        ("1\u00a0234", "1234", "1234"),
        ("10-", "-10", "-10"),
        ("0", "0", "0"),
        ("1,2E+05", "1.2E+5", None),
        ("99999999999999999999.99", None, "99999999999999999999.99"),
    ],
)
async def test_numbers_are_read_in_every_way_they_allow(text, comma, point):
    options = {k: str(v) for k, v in read_number(text).options.items()}
    assert options == {
        mark: value for mark, value in ((",", comma), (".", point)) if value
    }


@pytest.mark.parametrize(
    "text",
    ["", "abc", "00123", "01310-100", "11 98765-4321", "1.23.4", "--5", "(-5)", "12E3"]
    + ["R$ 5 R$", "1,2,3", "٣", "1" * 41, "03/04/2026", "=1+1"],
)
async def test_other_text_is_not_a_number(text):
    assert read_number(text) is None


async def test_dates_are_read_in_every_way_they_allow():
    assert read_date("03/04/2026").options == {
        "dmy": date(2026, 4, 3),
        "mdy": date(2026, 3, 4),
    }
    assert read_date("25/12/2026").options == {"dmy": date(2026, 12, 25)}
    assert read_date("12/25/26").options == {"mdy": date(2026, 12, 25)}
    assert read_date("03.04.2026").options == {"dmy": date(2026, 4, 3)}
    assert read_date("2026-04-03T10:20:30Z").options["dmy"] == datetime(
        2026, 4, 3, 10, 20, 30
    )
    assert read_date("31/02/2026") is None
    assert read_date("5511987654321") is None


async def test_a_brazilian_csv_is_described_and_added_up():
    async with Opened(SALES) as file:
        assert file.described["rows"] == 5
        assert file.column("Data") == {
            "name": "Data",
            "type": "date",
            "format": "dd/mm/yyyy",
        }
        assert file.column("Valor") == {
            "name": "Valor",
            "type": "number",
            "format": "1.234,56",
            "other_cells": 1,
            "units": ["BRL"],
        }
        assert file.column("Pedidos")["empty_cells"] == 1
        assert "Windows-1252" in str(file.described["notes"])
        assert file.described["sample"][0][1] == "São Paulo"

        answer = await file.ask(measures=[{"op": "sum", "column": "Valor"}])
        # 1234.56 + 0.10 - 34.56 + 0.20, which binary fractions would not give.
        assert answer["rows"] == [["1200.3"]]
        assert answer["notes"] == ["Valor: 1 cells are not numbers and were left out"]
        assert await file.figure("average", "Valor") == "300.075"
        assert await file.figure("min", "Valor") == "-34.56"
        assert await file.figure("max", "Data") == "2026-05-31"
        assert await file.figure("distinct", "Cidade") == 4

        answer = await file.ask(
            group_by=[{"column": "Data", "by": "month"}],
            measures=[
                {"op": "count"},
                {"op": "sum", "column": "Valor"},
                {"op": "share", "column": "Pedidos"},
            ],
        )
        assert [c["name"] for c in answer["columns"]] == [
            "Data (month)",
            "count",
            "sum(Valor)",
            "share(Pedidos)",
        ]
        assert answer["rows"] == [
            ["2026-04", 2, "1234.66", 40],
            ["2026-05", 3, "-34.36", 60],
        ]


async def test_filters_sorting_and_limits():
    async with Opened(SALES) as file:

        async def cities(**query):
            return [
                row[0] for row in (await file.ask(columns=["Cidade"], **query))["rows"]
            ]

        def by(column, op, value=None):
            return {"filters": [{"column": column, "op": op, "value": value}]}

        assert await cities(**by("Cidade", "eq", "RECIFE")) == ["Recife", "recife"]
        assert await cities(**by("Cidade", "contains", "olin")) == ["Olinda"]
        assert await cities(**by("Cidade", "in", ["Olinda", "Natal"])) == ["Olinda"]
        assert await cities(**by("Valor", "lt", 0.2)) == ["Olinda", "São Paulo"]
        assert await cities(**by("Valor", "eq", 0.1)) == ["Olinda"]
        assert await cities(**by("Pedidos", "empty")) == ["Recife"]
        assert await cities(**by("Data", "gte", "2026-05-31")) == ["Recife", "recife"]
        assert (await file.ask(**by("Data", "ne", "2026-05-31")))["matched_rows"] == 3

        answer = await file.ask(sort=[{"by": "Valor", "descending": True}], limit=4)
        assert [row[2] for row in answer["rows"]] == ["1234.56", "0.2", "0.1", "-34.56"]
        assert answer["notes"] == ["these are 4 of 5 result rows"]


@pytest.mark.parametrize(
    "query",
    [
        {"columns": ["Missing"]},
        {"measures": [{"op": "sum", "column": "Cidade"}]},
        {"filters": [{"column": "Cidade", "op": "gt", "value": 3}]},
        {"filters": [{"column": "Valor", "op": "gt", "value": "ten"}]},
        {"sort": [{"by": "Missing"}]},
        {"sheet": "Other"},
        {"group_by": [{"column": "Cidade", "by": "month"}], "sort": [{"by": "x"}]},
        {
            "formats": {"Valor": "dd/mm/yyyy"},
            "measures": [{"op": "sum", "column": "Valor"}],
        },
        {"measures": [{"op": "count"}, {"op": "count"}]},
    ],
)
async def test_a_query_that_makes_no_sense_is_explained(query):
    async with Opened(SALES) as file:
        with pytest.raises(ValueError):
            await file.ask(**query)
        # The process is still there for a better one.
        assert await file.figure("sum", "Pedidos") == 10


@pytest.mark.parametrize(
    "query",
    [
        {"sql": "select 1"},
        {"measures": [{"op": "eval", "column": "a"}]},
        {"measures": [{"op": "sum"}]},
        {"filters": [{"column": "a", "op": "eq"}]},
        {"filters": [{"column": "a", "op": "in", "value": 1}]},
        {"columns": ["a"], "measures": [{"op": "count"}]},
        {"limit": 0},
        {"formats": {"a": "%d"}},
    ],
)
async def test_only_the_listed_operations_exist(query):
    with pytest.raises(ValidationError):
        Query.model_validate(query)


async def test_an_ambiguous_column_is_reported_and_never_guessed():
    async with Opened(
        b"item,price,day\nA,1.234,03/04/2026\nB,2.500,05/06/2026\n"
    ) as file:
        assert file.column("price")["ambiguous"] == "1.234,56 or 1,234.56"
        assert file.column("day")["ambiguous"] == "dd/mm/yyyy or mm/dd/yyyy"
        with pytest.raises(ValueError, match="Ask the person"):
            await file.figure("sum", "price")
        with pytest.raises(ValueError, match="Ask the person"):
            await file.ask(group_by=[{"column": "day", "by": "month"}])
        # Listing the rows decides nothing.
        answer = await file.ask()
        assert answer["rows"][0] == ["A", "1.234", "03/04/2026"]
        assert "price is ambiguous and is shown as written" in answer["notes"]

        for chosen, total in (("1.234,56", 3734), ("1,234.56", "3.734")):
            answer = await file.ask(
                measures=[{"op": "sum", "column": "price"}], formats={"price": chosen}
            )
            assert answer["rows"] == [[total]]
            assert answer["notes"] == [
                f"price was read as {chosen}, as the request says"
            ]


async def test_a_format_taken_from_another_column_is_mentioned():
    async with Opened(b"a;b\n1.234;0,5\n2.000;1,5\n") as file:
        assert file.column("a")["format_taken_from"] == "b"
        answer = await file.ask(measures=[{"op": "sum", "column": "a"}])
        assert answer["rows"] == [[3234]]
        assert "read as 1.234,56, like b" in answer["notes"][0]
    # Two columns that disagree settle nothing.
    async with Opened(b"a;b;c\n1.234;0,5;0.5\n2.000;1,5;1.5\n") as file:
        assert "ambiguous" in file.column("a")


async def test_two_formats_in_one_column():
    async with Opened(b"a;b\n0,5;x\n0.25;x\n1.234;x\n") as file:
        assert file.column("a")["format"] == "mixed"
        answer = await file.ask(measures=[{"op": "sum", "column": "a"}])
        assert answer["rows"] == [["0.75"]]
        assert any("could be either" in note for note in answer["notes"])


async def test_amounts_in_two_currencies_are_not_added_up():
    async with Opened(b"v;w\nR$ 1,00;1\nUS$ 1,00;1\n50%;1\n") as file:
        assert file.column("v")["units"] == ["%", "BRL", "USD"]
        with pytest.raises(ValueError, match="mixes"):
            await file.figure("sum", "v")
        only = [{"column": "v", "op": "contains", "value": "R$"}]
        assert await file.figure("sum", "v", filters=only) == 1


@pytest.mark.parametrize(
    ("text", "names", "rows"),
    [
        ("a,b\n1,2\n", ["a", "b"], 1),
        ("a\tb\n1,5\t2\n", ["a", "b"], 1),
        ("a|b\n1|2\n", ["a", "b"], 1),
        ("sep=;\na;b\n1;2\n", ["a", "b"], 1),
        ('a;b\n"x;\ny";2\n', ["a", "b"], 1),
        ("a,b;c\n1,5;2\n2,5;3\n", ["a,b", "c"], 2),
        ("only\nx\n", ["only"], 1),
        ("a;a;\n1;2;3\n", ["a", "a (2)", "Column C"], 1),
        ("Report\n\na;b;c\n1;2;3\n", ["a", "b", "c"], 1),
        ("5;6\n7;8\n", ["Column A", "Column B"], 2),
        ("City;2024;2025\nX;1;2\n", ["City", "2024", "2025"], 1),
        ("a;b\n1;2;3\n\n;;\n", ["a", "b", "Column C"], 1),
    ],
)
@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig", "utf-16"])
async def test_shapes_of_csv(text, names, rows, encoding):
    async with Opened(text.encode(encoding)) as file:
        assert [c["name"] for c in file.described["columns"]] == names
        assert file.described["rows"] == rows


async def test_rows_with_totals_are_pointed_out():
    async with Opened(b"city;v\nX;1\nTotal geral;1\n") as file:
        assert "adding things up twice" in str(file.described["notes"])


async def test_an_xlsx_is_read_with_its_sheets_dates_and_saved_formulas():
    def day(workbook, sheet, r, c):
        style = workbook.add_format({"num_format": "dd/mm/yyyy"})
        sheet.write_datetime(r, c, datetime(2026, 3, 4), style)

    def formula(workbook, sheet, r, c):
        sheet.write_formula(r, c, "=B2*1000", value=7)

    data = book(
        ("Capa", []),
        (
            "Vendas",
            [["Cidade", "Valor", "Dia", "Soma"], ["X", 0.1, day, formula], ["Y", 0.2]],
        ),
        ("Metas", [["Meta"], [5]]),
    )
    async with Opened(data) as file:
        assert file.described["sheet"] == "Vendas"
        assert [s["name"] for s in file.described["sheets"]] == [
            "Capa",
            "Vendas",
            "Metas",
        ]
        assert "were not calculated" in str(file.described["notes"])
        assert await file.figure("sum", "Valor") == "0.3"
        assert await file.figure("sum", "Soma") == 7
        assert await file.figure("max", "Dia") == "2026-03-04"
        assert await file.figure("sum", "Meta", sheet="Metas") == 5
        assert (await file.process.describe("Metas"))["rows"] == 1
        with pytest.raises(ValueError, match="no sheet"):
            await file.process.describe("Outra")


async def test_a_formula_without_a_saved_value_is_reported():
    data = book(
        ("S", [["a", "b"], [1, lambda w, s, r, c: s.write_formula(r, c, "=1+1")]])
    )
    data = rezip(
        data,
        lambda name, content: (
            content.replace(b"</f><v>0</v>", b"</f>") if "sheet1" in name else content
        ),
    )
    async with Opened(data) as file:
        assert "1 formulas have no saved value" in str(file.described["notes"])


async def test_archives_that_would_unpack_to_too_much_are_refused():
    small = book(("S", [["a"], [1]]))
    huge = rezip(
        small, lambda n, c: b" " * 120_000_000 if n == "xl/sharedStrings.xml" else c
    )
    assert len(huge) < 200_000
    started = time.monotonic()
    assert await refusal(huge) == "too_large"
    # The same, with an archive that lies about its size.
    size = struct.pack("<I", 120_000_000)
    assert await refusal(huge.replace(size, struct.pack("<I", 1000))) in (
        "too_large",
        "unreadable",
    )
    assert time.monotonic() - started < 15
    many = io.BytesIO(small)
    with zipfile.ZipFile(many, "a") as archive:
        for index in range(1100):
            archive.writestr(f"x{index}", "")
    assert await refusal(many.getvalue()) == "too_large"


async def test_a_sheet_that_is_nearly_empty_but_enormous_is_refused():
    data = book(("S", [["a"], [1]]))

    def far(name, content):
        if "sheet1" not in name:
            return content
        return content.replace(
            b"</sheetData>",
            b'<row r="1048576"><c r="XFD1048576"><v>1</v></c></row></sheetData>',
        )

    assert await refusal(rezip(data, far)) in ("too_large", "unreadable")


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (b"PK\x03\x04 not really a zip", "unreadable"),
        (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 600, "protected_or_old"),
        (b"%PDF-1.7\n1 0 obj", "unsupported"),
        (b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "unsupported"),
        (b"\n\n", "empty"),
        (b"a;b\n" + b"1;2\n" * 100_100, "too_large"),
        (b";".join([b"x"] * 201), "too_large"),
        (b"a\n" + b"x" * 200_000, "unreadable"),
    ],
    ids=["zip", "ole", "pdf", "png", "empty", "rows", "columns", "cell"],
)
async def test_what_cannot_be_read_is_refused(data, code):
    assert await refusal(data) == code
    assert all(code in messages for messages in REFUSALS.values())


async def test_damaged_workbooks_are_refused():
    data = book(("S", [["a", "b"], [1, 2]]))
    assert await refusal(data[: len(data) // 2]) == "unreadable"
    assert (
        await refusal(rezip(data, lambda n, c: None if n == "xl/workbook.xml" else c))
        == "unsupported"
    )
    assert await refusal(rezip(data, lambda n, c: c[:50] if "sheet1" in n else c)) in (
        "unreadable",
        "empty",
    )
    laughs = (
        b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaaaaaaaa">'
        b'<!ENTITY b "&a;&a;&a;&a;"><!ENTITY f SYSTEM "file:///etc/passwd">]>'
        b'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        b'<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&f;&b;</t></is></c></row>'
        b"</sheetData></worksheet>"
    )
    try:
        async with Opened(
            rezip(data, lambda n, c: laughs if "sheet1" in n else c)
        ) as file:
            assert "root:" not in json.dumps(file.described)
            assert "aaaa" not in json.dumps(file.described)
    except FileRefused as error:
        assert error.code in ("unreadable", "empty")


async def test_the_process_can_open_nothing(tmp_path):
    """Runs the worker's own confinement, then tries what an attacker would."""
    import asyncio
    import sys

    from rimpo_gateway.files import _worker

    script = tmp_path / "try.py"
    script.write_text(
        "import runpy, socket, os, sys\n"
        f"worker = runpy.run_path({str(Path(_worker.__file__))!r}, run_name='x')\n"
        "worker['confine']()\n"
        "def attempt(action):\n"
        "    try:\n"
        "        action()\n"
        "        return 'done'\n"
        "    except OSError as error:\n"
        "        return error.errno\n"
        "tries = [socket.socket, lambda: open('/etc/passwd'),\n"
        "         lambda: (os.close(0), socket.socket()), os.pipe]\n"
        "print([attempt(action) for action in tries])\n"
    )
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-I", str(script), stdin=-3, stdout=-1
    )
    output, _ = await process.communicate()
    assert output.decode().strip() == "[24, 24, 24, 24]"


async def test_a_process_that_stops_ends_only_that_file():
    async with Opened(SALES) as file:
        file.process.process.kill()
        with pytest.raises(ValueError, match="memory or time"):
            await file.ask()


EVIL = [
    '=HYPERLINK("https://evil.example","x")',
    "+1+1",
    "-2+3",
    "@SUM(A1)",
    "\t=1+1",
    "＝1+1",
    " =1+1",
]


def evil_csv() -> bytes:
    output = io.StringIO()
    writer = csv.writer(output, delimiter=";")
    writer.writerow(["=cmd|' /C calc'!A0", "v"])
    writer.writerows([cell, "-1,5"] for cell in EVIL)
    return output.getvalue().encode()


async def test_a_returned_csv_has_no_formulas_and_keeps_the_persons_style():
    async with Opened(evil_csv()) as file:
        result, data = await file.process.export(Query(), "csv")
    assert result["rows"] == len(EVIL)
    assert data.startswith(b"\xef\xbb\xbf")
    rows = list(csv.reader(io.StringIO(data.decode("utf-8-sig")), delimiter=";"))
    for row in rows:
        assert row[0].startswith("'"), row
    # A negative number is not a formula.
    assert {row[1] for row in rows[1:]} == {"-1,5"}


async def test_a_returned_xlsx_holds_text_and_numbers_only():
    async with Opened(evil_csv()) as file:
        _, data = await file.process.export(Query(), "xlsx")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        sheet = archive.read("xl/worksheets/sheet1.xml")
        assert b"<f" not in sheet and b"hyperlink" not in sheet
        assert not any(
            "vba" in name or "external" in name for name in archive.namelist()
        )
    rows = (
        CalamineWorkbook.from_filelike(io.BytesIO(data))
        .get_sheet_by_index(0)
        .to_python()
    )
    assert rows[1] == [EVIL[0], -1.5]


async def test_a_returned_xlsx_keeps_exact_values():
    long = "12345678901234567890.12"
    async with Opened(
        f"n;d;t\n{long};2026-03-04;x\n1.5;2026-03-04;y\n".encode()
    ) as file:
        _, data = await file.process.export(Query(), "xlsx")
        assert await file.figure("sum", "n") == str(Decimal(long) + Decimal("1.5"))
    rows = (
        CalamineWorkbook.from_filelike(io.BytesIO(data))
        .get_sheet_by_index(0)
        .to_python()
    )
    assert rows[1:] == [[long, date(2026, 3, 4), "x"], [1.5, date(2026, 3, 4), "y"]]


@pytest.mark.parametrize(
    ("asked", "given"),
    [
        ("Vendas por mês", "Vendas por mês.csv"),
        ("vendas.csv", "vendas.csv"),
        ("../../etc/passwd", "-..-etc-passwd.csv"),
        ("a\u202ecsv.exe", "acsv.exe.csv"),
        ("x.xlsx.csv", "x.csv"),
        ("...", "file.csv"),
        ("a\nb\0c", "abc.csv"),
        ("n" * 120, "n" * 80 + ".csv"),
        ("CON: <a>|?", "CON- -a---.csv"),
    ],
)
async def test_names_of_returned_files_are_safe(asked, given):
    assert file_name(asked, "csv") == given


async def test_large_answers_are_cut_and_say_so():
    rows = "\n".join(f"{i};{'texto ' * 30}" for i in range(500))
    async with Opened(f"n;t\n{rows}".encode()) as file:
        answer = await file.ask()
        assert len(json.dumps(answer)) < 5500 and len(answer["rows"]) < 50
        assert answer["notes"] == [
            f"these are {len(answer['rows'])} of 500 result rows"
        ]
        assert len(json.dumps(file.described)) <= 5000


async def test_refusals_follow_the_persons_language():
    assert explain("empty", "pt-BR") == "Esse arquivo não tem dados."
    assert explain("empty", "de") == explain("empty", None) == "That file has no data."
    assert REFUSALS["pt"].keys() == REFUSALS["en"].keys()


async def test_a_file_to_send_needs_a_known_format():
    with pytest.raises(ValidationError):
        SendFile.model_validate(
            {"tool": "send_file", "query": {}, "format": "xlsm", "name": "x"}
        )

"""A result as a CSV or XLSX file. Runs in the isolated process.

Cells come from a file others wrote, so none may become a formula where the result is
opened."""

import csv
import io
from datetime import date, datetime
from decimal import Decimal

import xlsxwriter

from .compute import Answer, Result
from .reader import CsvStyle
from .values import read_number

# What makes a spreadsheet program take a CSV cell for a formula, also in full width.
FORMULA_STARTS = tuple("=+-@\t\r\n＝＋－＠")
MAX_CELL = 32_767


def write(answer: Answer, kind: str, style: CsvStyle) -> bytes:
    return write_xlsx(answer) if kind == "xlsx" else write_csv(answer, style)


def safe(text: str) -> str:
    """Text a spreadsheet program will not run. A plain negative number is left alone."""
    if text.lstrip().startswith(FORMULA_STARTS) and read_number(text) is None:
        return f"'{text}"
    return text


def write_csv(answer: Answer, style: CsvStyle) -> bytes:
    output = io.StringIO()
    # The mark tells Excel that the text is UTF-8.
    output.write("\ufeff")
    writer = csv.writer(output, delimiter=style.delimiter)

    def cell(value: Result) -> str:
        if value is None:
            return ""
        if isinstance(value, Decimal):
            return f"{value:f}".replace(".", style.decimal)
        if isinstance(value, datetime):
            return value.isoformat(sep=" ", timespec="seconds")
        if isinstance(value, date):
            return value.isoformat()
        return safe(str(value))

    writer.writerow([safe(name) for name, _ in answer.columns])
    writer.writerows([cell(value) for value in row] for row in answer.rows)
    return output.getvalue().encode()


def write_xlsx(answer: Answer) -> bytes:
    output = io.BytesIO()
    book = xlsxwriter.Workbook(
        output,
        {
            # Nothing is written to disk.
            "in_memory": True,
            "strings_to_formulas": False,
            "strings_to_urls": False,
            "strings_to_numbers": False,
        },
    )
    sheet = book.add_worksheet()
    header = book.add_format({"bold": True})
    day = book.add_format({"num_format": "yyyy-mm-dd"})
    minute = book.add_format({"num_format": "yyyy-mm-dd hh:mm:ss"})
    widths = []
    for column, (name, _) in enumerate(answer.columns):
        sheet.write_string(0, column, name, header)
        widths.append(len(name))
    for number, row in enumerate(answer.rows, 1):
        for column, value in enumerate(row):
            if value is None:
                continue
            if isinstance(value, Decimal):
                # A spreadsheet number holds 15 digits. A longer one stays exact as text.
                if Decimal(repr(float(value))) == value:
                    sheet.write_number(number, column, float(value))
                else:
                    sheet.write_string(number, column, f"{value:f}")
            elif isinstance(value, date) and value.year >= 1900:
                timed = isinstance(value, datetime)
                sheet.write_datetime(number, column, value, minute if timed else day)
            else:
                sheet.write_string(number, column, str(value)[:MAX_CELL])
            widths[column] = max(widths[column], len(str(value)))
    for column, width in enumerate(widths):
        sheet.set_column(column, column, min(max(width + 2, 9), 60))
    sheet.freeze_panes(1, 0)
    book.close()
    return output.getvalue()

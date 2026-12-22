import type { Cell, Measure, TableData } from './workData';

/*
 * Numbers the reader's way, and the CSV file of a table. A number stays a number until here.
 */

/** Decimals enough for the value: small amounts keep the digits that tell them from zero. */
const digits = (value: number): Intl.NumberFormatOptions =>
  value !== 0 && Math.abs(value) < 1e-6
    ? { maximumSignificantDigits: 6 }
    : { maximumFractionDigits: 10 };

/** What follows a number that has a unit of its own: "120 ms". Percent has the language's form. */
const withUnit = (text: string, unit: string) => `${text}\u00a0${unit}`;

export const formatNumber = (
  value: number,
  language: string,
  { unit, currency }: Measure = {}
): string => {
  if (currency) {
    // Below one, more decimals than the currency's own: 0.0042 is not 0.00.
    const small = value !== 0 && Math.abs(value) < 1;
    return new Intl.NumberFormat(language, {
      style: 'currency',
      currency,
      ...(small ? { maximumFractionDigits: 6 } : {}),
    }).format(value);
  }
  if (unit === '%') {
    return new Intl.NumberFormat(language, {
      style: 'unit',
      unit: 'percent',
      ...digits(value),
    }).format(value);
  }
  const text = new Intl.NumberFormat(language, digits(value)).format(value);
  return unit ? withUnit(text, unit) : text;
};

/**
 * The labels of an axis, all in one style: in full under 10,000, compact from there on when
 * that loses nothing. A unit other than percent is written once, beside the axis.
 */
export const formatTicks = (
  ticks: number[],
  language: string,
  { unit, currency }: Measure = {}
): string[] => {
  const largest = Math.max(...ticks.map(Math.abs));
  const compact =
    largest >= 10000 && ticks.every((tick) => Number(tick.toPrecision(4)) === tick)
      ? ({ notation: 'compact', maximumSignificantDigits: 4 } as const)
      : digits(Math.min(...ticks.map(Math.abs).filter((tick) => tick > 0)));
  let options: Intl.NumberFormatOptions = compact;
  if (currency) {
    options = {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      ...compact,
    };
  } else if (unit === '%') {
    options = { style: 'unit', unit: 'percent', ...compact };
  }
  const format = new Intl.NumberFormat(language, options);
  return ticks.map((tick) => format.format(tick));
};

// The byte order mark tells Excel that the file is UTF-8.
const BOM = '\uFEFF';
// A spreadsheet reads a cell that starts like this as a formula, the full-width forms included.
const FORMULA = /^[=+\-@\t\r＝＋－＠]/;

const quote = (text: string): string =>
  /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;

const csvText = (text: string): string => quote(FORMULA.test(text) ? `'${text}` : text);

const writesDecimalComma = (language: string): boolean =>
  new Intl.NumberFormat(language)
    .formatToParts(1.5)
    .some(({ type, value }) => type === 'decimal' && value === ',');

/**
 * A table as CSV (RFC 4180). Excel opens a file with the separators of the reader's language:
 * where decimals take a comma, columns are separated by semicolons.
 */
export const tableToCsv = ({ columns, rows }: TableData, language: string): string => {
  const comma = writesDecimalComma(language);
  const separator = comma ? ';' : ',';
  const cell = (value: Cell): string => {
    if (value === null) return '';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (typeof value === 'string') return csvText(value);
    const number = String(value);
    // The decimal comma never meets a comma separator here, so it needs no quotes.
    return comma ? number.replace('.', ',') : number;
  };
  const header = columns.map(({ label, unit, currency }) => {
    const measure = unit ?? currency;
    return csvText(measure ? `${label} (${measure})` : label);
  });
  const lines = [header, ...rows.map((row) => row.map(cell))];
  return BOM + lines.map((line) => `${line.join(separator)}\r\n`).join('');
};

export const csvBlob = (table: TableData, language: string): Blob =>
  new Blob([tableToCsv(table, language)], { type: 'text/csv;charset=utf-8' });

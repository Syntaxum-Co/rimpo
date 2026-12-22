/**
 * Reads CSV and TSV files (RFC 4180, with the delimiters and encodings spreadsheets write).
 * Runs in csv.worker.ts, so a large file does not freeze the page.
 */

/** Larger files are not opened: a phone would run out of memory. */
export const MAX_CSV_BYTES = 10 * 1000 * 1000;
/** The header and 50,000 rows. */
export const MAX_CSV_ROWS = 50_001;
export const MAX_CSV_COLUMNS = 200;
/** Without the header. */
export const MAX_CSV_CELLS = 1_000_000;

export type CsvLimits = { rows: number; columns: number; cells: number };
const LIMITS: CsvLimits = {
  rows: MAX_CSV_ROWS,
  columns: MAX_CSV_COLUMNS,
  cells: MAX_CSV_CELLS,
};

export type CsvColumn = {
  /** Every value in it is a number. */
  numeric: boolean;
  /** Characters of its longest value, up to MAX_WIDTH. Wide (East Asian) ones count twice. */
  width: number;
};

export type CsvTable = {
  /** The rows kept, the header first. A short row has fewer cells than `columns`. */
  rows: string[][];
  columns: CsvColumn[];
  /** What the file has, which can be more than what was kept. */
  totalRows: number;
  totalColumns: number;
};

export type CsvContent = CsvTable & { text: string };

/** Why a file has no table. */
export type CsvFault = 'too_large' | 'not_text' | 'empty';

const CSV_TYPES = ['text/csv', 'text/x-csv', 'application/csv', 'text/tab-separated-values'];

/** By type or by name: many devices send a CSV file as Excel, plain text or unknown bytes. */
export const isCsvFile = (name: string, mimeType: string): boolean =>
  /\.(csv|tsv)$/i.test(name.trim()) ||
  CSV_TYPES.includes(mimeType.split(';')[0].trim().toLowerCase());

/** What the file's card says it is. */
export const csvLabel = (name: string): string => (/\.tsv$/i.test(name.trim()) ? 'tsv' : 'csv');

/** The text of the file, or undefined when it is not text. */
export const decodeCsv = (bytes: Uint8Array): string | undefined => {
  let text: string;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = new TextDecoder('utf-16le').decode(bytes);
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    text = new TextDecoder('utf-16be').decode(bytes);
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      // What Excel writes in Brazil and most of Europe.
      text = new TextDecoder('windows-1252').decode(bytes);
    }
  }
  // No text file has a NUL; a workbook or a picture with a .csv name does.
  return text.includes('\0') ? undefined : text;
};

/**
 * Calls `onRow` for each record until it returns false. A quote that nothing closes is part of
 * the value, so one stray quote does not swallow the rest of the file.
 */
const readRows = (text: string, delimiter: string, onRow: (row: string[]) => boolean) => {
  const { length } = text;
  let row: string[] = [];
  let at = 0;
  let quotes = true;
  let nextDelimiter = -1;
  let nextLf = -1;
  let nextCr = -1;
  // Each search starts over only once its last result is behind, so the file is read once.
  const find = (char: string, last: number, from: number) => {
    if (last >= from) return last;
    const found = text.indexOf(char, from);
    return found === -1 ? length : found;
  };

  while (at < length) {
    let value = '';
    let start = at;
    if (quotes && text[at] === '"') {
      let from = at + 1;
      let close = text.indexOf('"', from);
      while (close !== -1 && text[close + 1] === '"') {
        value += text.slice(from, close + 1);
        from = close + 2;
        close = text.indexOf('"', from);
      }
      if (close === -1) {
        quotes = false;
        value = '';
      } else {
        value += text.slice(from, close);
        start = close + 1;
      }
    }

    nextDelimiter = find(delimiter, nextDelimiter, start);
    nextLf = find('\n', nextLf, start);
    nextCr = find('\r', nextCr, start);
    const end = Math.min(nextDelimiter, nextLf, nextCr);
    value += text.slice(start, end);
    row.push(value);

    at = end + 1;
    if (end === length || end !== nextDelimiter) {
      if (end === nextCr && text[at] === '\n') at += 1;
      if (!onRow(row)) return;
      row = [];
    } else if (at === length) {
      // The file ends right after a delimiter.
      row.push('');
      onRow(row);
    }
  }
};

const DELIMITERS = ['\t', ';', '|', ','];
const SAMPLE_ROWS = 50;

const mostCommon = (values: number[]): number => {
  const counts = new Map<number, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return Array.from(counts).reduce((best, next) => (next[1] > best[1] ? next : best), [1, 0])[0];
};

/**
 * The delimiter that gives the first rows as many cells as the header. When a title stands above
 * the table, the one that gives most rows the same number of cells.
 */
export const detectDelimiter = (text: string): string => {
  const candidates = DELIMITERS.map((delimiter) => {
    const sizes: number[] = [];
    readRows(text, delimiter, (row) => {
      if (row.length > 1 || row[0].trim()) sizes.push(row.length);
      return sizes.length < SAMPLE_ROWS;
    });
    const share = (size: number) =>
      sizes.filter((other) => other === size).length / Math.max(sizes.length, 1);
    const header = sizes[0] ?? 1;
    const common = mostCommon(sizes);
    return { delimiter, header, common, headerShare: share(header), commonShare: share(common) };
  });

  // Decimal commas split some rows of a file that uses another delimiter, but not its header.
  const byHeader = candidates
    .filter(({ header, headerShare }) => header > 1 && headerShare >= 0.5)
    .sort((a, b) => b.headerShare - a.headerShare)[0];
  if (byHeader) return byHeader.delimiter;
  const byRows = candidates
    .filter(({ delimiter, common }) => common > (delimiter === ',' ? 2 : 1))
    .sort((a, b) => b.commonShare - a.commonShare)[0];
  if (byRows) return byRows.delimiter;
  // Rows of every length, or one column: a tab would have been found above, so it splits nothing.
  return candidates.find(({ header }) => header > 1)?.delimiter ?? '\t';
};

// 1234.5, 1.234,50, 1 234, R$ 10,00, -3%, (12.00), 1.2e-5. Not codes such as 01310 or dates.
const NUMBER =
  /^\(?[-+\u2212]?\s?(?:R\$|US\$|[$€£¥])?\s?[-+\u2212]?(?:\d{1,3}(?:([.,'\u2019 \u00a0\u202f])\d{3})(?:\1\d{3})*(?:[.,]\d+)?|(?:0|[1-9]\d*)(?:[.,]\d+)?(?:e[-+]?\d+)?)\s?(?:%|€)?\)?$/i;
export const isNumeric = (value: string): boolean =>
  value.length <= 40 && NUMBER.test(value.trim());

const MAX_WIDTH = 60;
const textWidth = (value: string): number => {
  let width = 0;
  for (let i = 0; i < value.length && width < MAX_WIDTH; i += 1) {
    width += value.charCodeAt(i) >= 0x2e80 ? 2 : 1;
  }
  return Math.min(width, MAX_WIDTH);
};

export const parseCsv = (text: string, limits: CsvLimits = LIMITS): CsvTable => {
  // Excel's own way to name the delimiter, on a first line that is not data.
  const named = /^sep=(.)(?:\r\n|\r|\n|$)/i.exec(text);
  const body = named ? text.slice(named[0].length) : text;
  const delimiter = named ? named[1] : detectDelimiter(body);

  const rows: string[][] = [];
  let totalRows = 0;
  let totalColumns = 0;
  let cells = 0;
  let full = false;
  readRows(body, delimiter, (row) => {
    totalRows += 1;
    totalColumns = Math.max(totalColumns, row.length);
    const kept = row.length > limits.columns ? row.slice(0, limits.columns) : row;
    full ||= rows.length >= limits.rows || cells + kept.length > limits.cells;
    if (!full) {
      if (rows.length > 0) cells += kept.length;
      rows.push(kept);
    }
    return true;
  });

  const columns = Array.from({ length: Math.min(totalColumns, limits.columns) }, (_, index) => {
    let numbers = 0;
    let others = 0;
    let width = 0;
    rows.forEach((row, rowIndex) => {
      const value = row[index];
      if (!value) return;
      if (width < MAX_WIDTH) width = Math.max(width, textWidth(value));
      if (rowIndex === 0 || others > 0 || !value.trim()) return;
      if (isNumeric(value)) numbers += 1;
      else others += 1;
    });
    return { numeric: numbers > 0 && others === 0, width };
  });

  return { rows, columns, totalRows, totalColumns };
};

export const readCsv = (bytes: Uint8Array): CsvContent | CsvFault => {
  if (bytes.byteLength > MAX_CSV_BYTES) return 'too_large';
  const text = decodeCsv(bytes);
  if (text === undefined) return 'not_text';
  if (!text.trim()) return 'empty';
  return { ...parseCsv(text), text };
};

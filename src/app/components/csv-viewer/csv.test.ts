import { describe, expect, it } from 'vitest';
import {
  CsvContent,
  decodeCsv,
  detectDelimiter,
  isCsvFile,
  isNumeric,
  MAX_CSV_BYTES,
  parseCsv,
  readCsv,
} from './csv';

const rows = (text: string) => parseCsv(text).rows;
const bytes = (...values: number[]) => Uint8Array.from(values);
const utf8 = (text: string) => new TextEncoder().encode(text);

describe('isCsvFile', () => {
  it('goes by the name when the type says something else', () => {
    ['application/vnd.ms-excel', 'text/plain', 'application/octet-stream', ''].forEach((type) =>
      expect(isCsvFile('Vendas 2026.CSV', type)).toBe(true)
    );
    expect(isCsvFile('export.tsv', 'text/plain')).toBe(true);
  });

  it('goes by the type when the name has no extension', () => {
    expect(isCsvFile('export', 'text/csv; charset=utf-8')).toBe(true);
    expect(isCsvFile('export', 'text/tab-separated-values')).toBe(true);
  });

  it('leaves other files alone', () => {
    expect(isCsvFile('book.xls', 'application/vnd.ms-excel')).toBe(false);
    expect(isCsvFile('notes.txt', 'text/plain')).toBe(false);
    expect(isCsvFile('data.csv.zip', 'application/zip')).toBe(false);
  });
});

describe('parseCsv', () => {
  it('reads quotes, escaped quotes, and delimiters and line breaks inside them', () => {
    expect(rows('a,b\r\n"x, ""y""","1\r\n2"\r\n"",z\r\n')).toEqual([
      ['a', 'b'],
      ['x, "y"', '1\r\n2'],
      ['', 'z'],
    ]);
  });

  it('ends a row at LF, CRLF or CR, with or without one at the end', () => {
    const expected = [
      ['a', 'b'],
      ['1', '2'],
    ];
    ['a,b\n1,2', 'a,b\r\n1,2\r\n', 'a,b\r1,2\r'].forEach((text) =>
      expect(rows(text)).toEqual(expected)
    );
  });

  it('keeps empty cells, also at the end of a row or of the file', () => {
    expect(rows('a,b,c\n,,\n1,,')).toEqual([
      ['a', 'b', 'c'],
      ['', '', ''],
      ['1', '', ''],
    ]);
  });

  it('keeps rows of different lengths and counts the longest', () => {
    const table = parseCsv('a,b\n1\n1,2,3\n\n4,5');
    expect(table.rows).toEqual([['a', 'b'], ['1'], ['1', '2', '3'], [''], ['4', '5']]);
    expect(table.totalColumns).toBe(3);
    expect(table.columns).toHaveLength(3);
  });

  it('takes a quote that nothing closes as text', () => {
    expect(rows('a,b\n"x,1\ny,2')).toEqual([
      ['a', 'b'],
      ['"x', '1'],
      ['y', '2'],
    ]);
    expect(rows('a,b\n5" pipe,"ok" then\n')).toEqual([
      ['a', 'b'],
      ['5" pipe', 'ok then'],
    ]);
  });

  it('reads many unclosed quotes in one pass', () => {
    const started = performance.now();
    expect(parseCsv(`a,b\n${'"x"",1\n'.repeat(100_000)}`).totalRows).toBeGreaterThan(0);
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it('keeps markup and formulas as they are', () => {
    expect(rows('a,b\n<img src=x>,=1+1')[1]).toEqual(['<img src=x>', '=1+1']);
  });

  it('counts what it does not keep', () => {
    const text = 'a,b,c\n1,2,3\n4,5,6\n7,8,9,10';
    const byRows = parseCsv(text, { rows: 2, columns: 2, cells: 100 });
    expect(byRows.rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(byRows.columns).toHaveLength(2);
    expect([byRows.totalRows, byRows.totalColumns]).toEqual([4, 4]);
    expect(parseCsv(text, { rows: 100, columns: 100, cells: 4 }).rows).toHaveLength(2);
  });

  it('marks columns that hold only numbers', () => {
    const { columns } = parseCsv('name;total;zip;none\nAna;1.234,50;01310;\nRui;;04567;');
    expect(columns.map(({ numeric }) => numeric)).toEqual([false, true, false, false]);
  });
});

describe('detectDelimiter', () => {
  it.each([',', ';', '\t', '|'])('finds %j', (delimiter) => {
    expect(detectDelimiter(['a', 'b', 'c'].join(delimiter))).toBe(delimiter);
  });

  it('is not misled by decimal commas', () => {
    expect(detectDelimiter('item;preço;peso\nA;1,50;2,5\nB;3,20;1,0')).toBe(';');
    expect(detectDelimiter('item;preço\nA;1,50\nB;3,20')).toBe(';');
  });

  it('does not count delimiters inside quotes', () => {
    expect(detectDelimiter('a,b\n"x;y;z",1\n"p;q;r",2')).toBe(',');
  });

  it('looks past a title above the table', () => {
    expect(detectDelimiter('Relatório, 2026\n\na;b;c\n1;2;3\n4;5;6')).toBe(';');
  });

  it('keeps one column whole', () => {
    expect(rows('valor\n1,5\n2,5')).toEqual([['valor'], ['1,5'], ['2,5']]);
    expect(rows('name\nAna\nRui')).toEqual([['name'], ['Ana'], ['Rui']]);
  });

  it('goes by the header when every row has another length', () => {
    expect(detectDelimiter('a,b\n1\n2\n3,4,5')).toBe(',');
  });

  it('follows the line that Excel reads', () => {
    expect(rows('sep=;\r\na,b;c\r\n1,2;3')).toEqual([
      ['a,b', 'c'],
      ['1,2', '3'],
    ]);
  });
});

describe('isNumeric', () => {
  it.each([
    '0',
    '-3',
    '1234.5',
    '1.234.567,89',
    '1,234',
    '1 234,5',
    'R$ 10,00',
    '$5',
    '12%',
    '(3.00)',
    '1e-5',
    ' 7 ',
  ])('takes %s', (value) => expect(isNumeric(value)).toBe(true));
  it.each(['', '01310', '12.05.2026', '2026-12-22', '10.0.0.1', '1.2.3', '+', '5 kg', '-'])(
    'refuses %j',
    (value) => expect(isNumeric(value)).toBe(false)
  );
});

describe('decodeCsv', () => {
  it('reads UTF-8 with and without a mark', () => {
    expect(decodeCsv(utf8('São,€'))).toBe('São,€');
    expect(decodeCsv(bytes(0xef, 0xbb, 0xbf, ...utf8('São')))).toBe('São');
  });

  it('reads UTF-16 with a mark, in both orders', () => {
    expect(decodeCsv(bytes(0xff, 0xfe, 0x53, 0, 0xe3, 0, 0x6f, 0))).toBe('São');
    expect(decodeCsv(bytes(0xfe, 0xff, 0, 0x53, 0, 0xe3, 0, 0x6f))).toBe('São');
  });

  it('reads Windows-1252 when the bytes are not UTF-8', () => {
    expect(decodeCsv(bytes(0x53, 0xe3, 0x6f, 0x3b, 0x80))).toBe('São;€');
  });
});

describe('readCsv', () => {
  it('gives the table and the text', () => {
    const content = readCsv(utf8('a,b\n1,2')) as CsvContent;
    expect(content.text).toBe('a,b\n1,2');
    expect(content.rows).toHaveLength(2);
  });

  it('refuses empty, binary and very large files', () => {
    expect(readCsv(bytes())).toBe('empty');
    expect(readCsv(utf8(' \r\n'))).toBe('empty');
    expect(readCsv(bytes(0x50, 0x4b, 3, 4, 0, 0))).toBe('not_text');
    expect(readCsv(new Uint8Array(MAX_CSV_BYTES + 1))).toBe('too_large');
  });
});

import { describe, expect, it } from 'vitest';
import { Cell, chartTable, TableData } from './workData';
import { formatNumber, formatTicks, tableToCsv } from './workFormat';

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

describe('formatNumber', () => {
  it('writes numbers the way the language does', () => {
    expect(formatNumber(48210.5, 'en')).toBe('48,210.5');
    expect(formatNumber(48210.5, 'de')).toBe('48.210,5');
    expect(plain(formatNumber(48210.5, 'pt-BR', { currency: 'BRL' }))).toBe('R$ 48.210,50');
    expect(formatNumber(57, 'en', { unit: '%' })).toBe('57%');
    expect(plain(formatNumber(57.5, 'de', { unit: '%' }))).toBe('57,5 %');
    expect(plain(formatNumber(120, 'en', { unit: 'ms' }))).toBe('120 ms');
  });

  it('never shows a small value as zero, nor binary noise', () => {
    expect(formatNumber(0.1 + 0.2, 'en')).toBe('0.3');
    expect(formatNumber(0.0000000421, 'en')).toBe('0.0000000421');
    expect(formatNumber(0.0042, 'en', { currency: 'USD' })).toBe('$0.0042');
  });
});

describe('formatTicks', () => {
  it('is compact from 10,000 on, in one style, unless that loses something', () => {
    expect(formatTicks([0, 5000], 'en')).toEqual(['0', '5,000']);
    expect(formatTicks([0, 10000, 20000], 'en')).toEqual(['0', '10K', '20K']);
    expect(formatTicks([1000100, 1000200], 'en')).toEqual(['1,000,100', '1,000,200']);
    expect(formatTicks([0, 0.002], 'en', { currency: 'USD' })).toEqual(['$0', '$0.002']);
    expect(formatTicks([0, 50], 'en', { unit: '%' })).toEqual(['0%', '50%']);
    expect(formatTicks([0, 50], 'en', { unit: 'ms' })).toEqual(['0', '50']);
  });
});

describe('tableToCsv', () => {
  const table = (...rows: Cell[][]): TableData => ({
    columns: [
      { label: 'Name', numeric: false },
      { label: 'Share', numeric: true, unit: '%' },
    ],
    rows,
  });

  it('starts with the byte order mark and ends lines with CRLF', () => {
    expect(tableToCsv(table(['South', 57]), 'en')).toBe('\uFEFFName,Share (%)\r\nSouth,57\r\n');
  });

  it('quotes separators, quotes and line breaks', () => {
    expect(tableToCsv(table(['a,b', 1], ['say "hi"', 2], ['x\ny', null], ['p;q', 3]), 'en')).toBe(
      '\uFEFFName,Share (%)\r\n"a,b",1\r\n"say ""hi""",2\r\n"x\ny",\r\n"p;q",3\r\n'
    );
  });

  it('keeps text from becoming a formula, and numbers as numbers', () => {
    const cells = ['=1+1', '+1', '-2.5', '@SUM(A1)', '\tx', '＝1', '=HYPERLINK("http://x","y")'];
    const lines = tableToCsv(table(...cells.map((cell) => [cell, -4.5])), 'en').split('\r\n');
    expect(lines.slice(1, -1)).toEqual([
      "'=1+1,-4.5",
      "'+1,-4.5",
      "'-2.5,-4.5",
      "'@SUM(A1),-4.5",
      "'\tx,-4.5",
      "'＝1,-4.5",
      '"\'=HYPERLINK(""http://x"",""y"")",-4.5',
    ]);
    expect(tableToCsv(table(['\r=1', 0]), 'en')).toContain('"\'\r=1",0');
    const header = { columns: [{ label: '=cmd', numeric: false }], rows: [] };
    expect(tableToCsv(header, 'en')).toBe("\uFEFF'=cmd\r\n");
  });

  it('uses semicolons and decimal commas where the language does', () => {
    expect(tableToCsv(table(['South', 1234.5], ['North', true]), 'pt-BR')).toBe(
      '\uFEFFName;Share (%)\r\nSouth;1234,5\r\nNorth;TRUE\r\n'
    );
    expect(tableToCsv(table(['a', 1.5]), 'ja')).toContain('a,1.5');
  });

  it('has the numbers of a chart, one row per label', () => {
    const data = chartTable(
      {
        kind: 'line',
        title: 't',
        summary: 's',
        labels: ['Jul', 'Aug'],
        series: [
          { label: 'A', values: [1, null] },
          { label: 'B', values: [2, 3] },
        ],
      },
      'Category'
    );
    expect(tableToCsv(data, 'en')).toBe('\uFEFFCategory,A,B\r\nJul,1,2\r\nAug,,3\r\n');
  });
});

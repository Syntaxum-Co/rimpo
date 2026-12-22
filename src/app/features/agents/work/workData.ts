/*
 * The data components of rimpo's own A2UI catalog (`urn:rimpo:a2ui:work:1`): Table, Stats, Chart
 * and Source. The agent sends data, never colors, sizes, HTML or formulas; rimpo draws it.
 *
 * The contract is strict (docs/agents-outside-gateway.md): each reader gives the component
 * exactly as it will be drawn, or undefined when anything in it is malformed or over a limit,
 * and then the whole surface gives way to the message's text.
 */

export const A2UI_WORK_CATALOG = 'urn:rimpo:a2ui:work:1';

/** 32 KB for the whole surface, 4 data components, 2 of them charts. */
export const MAX_SURFACE_BYTES = 32 * 1024;
export const MAX_DATA_COMPONENTS = 4;
export const MAX_CHARTS = 2;

const MAX_COLUMNS = 8;
const MAX_ROWS = 50;
const MAX_CELL = 200;
const MAX_STATS = 6;
const MAX_SERIES = 6;
const MAX_LABELS = { bar: 24, line: 60 } as const;
const MAX_TITLE = 120;
const MAX_SUMMARY = 300;
const MAX_LABEL = 60;
const MAX_UNIT = 12;
const MAX_NUMBER = 1e15;
const CURRENCY = /^[A-Z]{3}$/;
// Matrix events cannot hold fractions, so they arrive written out: "48210.5".
const DECIMAL = /^-?\d+\.\d+$/;

export type Cell = string | number | boolean | null;

/** What a number counts: a short suffix or a currency, never both. */
export type Measure = { unit?: string; currency?: string };

export type TableColumn = Measure & { label: string; numeric: boolean };
export type TableData = { title?: string; columns: TableColumn[]; rows: Cell[][] };

export type Trend = 'up' | 'down' | 'flat';
export type StatItem = Measure & {
  label: string;
  value: string | number;
  change?: string;
  trend?: Trend;
};

export type ChartSeries = { label: string; values: (number | null)[] };
export type ChartData = Measure & {
  kind: 'bar' | 'line';
  title: string;
  summary: string;
  labels: string[];
  series: ChartSeries[];
};

export type WorkNode =
  | { type: 'table'; table: TableData }
  | { type: 'stats'; items: StatItem[] }
  | { type: 'chart'; chart: ChartData }
  | { type: 'source'; label: string };

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Follows a `{"@path"}` binding into the data model; anything else comes back as it is. */
export type Resolve = (value: unknown) => unknown;

/** Every item read, or undefined as soon as one of them, or their number, is not acceptable. */
const readAll = <T>(
  value: unknown,
  min: number,
  max: number,
  read: (item: unknown, index: number) => T | undefined
): T[] | undefined => {
  if (!Array.isArray(value) || value.length < min || value.length > max) return undefined;
  const items: T[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = read(value[index], index);
    if (item === undefined) return undefined;
    items.push(item);
  }
  return items;
};

const isDecimal = (value: unknown): value is string =>
  typeof value === 'string' && DECIMAL.test(value);

/** A JSON number, or a fraction written as a string. */
const readNumber = (value: unknown): number | undefined => {
  const number = isDecimal(value) ? Number(value) : value;
  return typeof number === 'number' && Math.abs(number) <= MAX_NUMBER ? number : undefined;
};

const readString = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : undefined;
};

const readMeasure = (raw: Raw): Measure | undefined => {
  if (raw.unit !== undefined && raw.currency !== undefined) return undefined;
  if (raw.unit !== undefined) {
    const unit = readString(raw.unit, MAX_UNIT);
    return unit ? { unit } : undefined;
  }
  if (raw.currency !== undefined) {
    if (typeof raw.currency !== 'string' || !CURRENCY.test(raw.currency)) return undefined;
    return { currency: raw.currency };
  }
  return {};
};

const readCell = (value: unknown, numeric: boolean): Cell | undefined => {
  if (value === null || typeof value === 'boolean') return value;
  if (numeric || typeof value === 'number') return readNumber(value);
  if (typeof value !== 'string') return undefined;
  return value.length > MAX_CELL ? `${value.slice(0, MAX_CELL - 1)}…` : value;
};

const readColumn = (raw: unknown): TableColumn | undefined => {
  if (!isObject(raw)) return undefined;
  const label = readString(raw.label, MAX_LABEL);
  const measure = readMeasure(raw);
  const known = raw.type === undefined || raw.type === 'text' || raw.type === 'number';
  if (!label || !measure || !known) return undefined;
  return { label, numeric: raw.type === 'number', ...measure };
};

const readTable = (raw: Raw, resolve: Resolve): TableData | undefined => {
  const title = raw.title === undefined ? undefined : readString(resolve(raw.title), MAX_TITLE);
  if (raw.title !== undefined && !title) return undefined;
  const columns = readAll(raw.columns, 1, MAX_COLUMNS, readColumn);
  if (!columns) return undefined;
  const rows = readAll(resolve(raw.rows), 0, MAX_ROWS, (row) =>
    readAll(row, columns.length, columns.length, (cell, index) =>
      readCell(cell, columns[index].numeric)
    )
  );
  return rows && { ...(title ? { title } : {}), columns, rows };
};

const TRENDS: Trend[] = ['up', 'down', 'flat'];

const readStats = (raw: Raw, resolve: Resolve): StatItem[] | undefined =>
  readAll(resolve(raw.items), 1, MAX_STATS, (item) => {
    if (!isObject(item)) return undefined;
    const label = readString(resolve(item.label), MAX_LABEL);
    const wanted = resolve(item.value);
    // Anything that is not a number is text of the agent's own: "3 h 20 min".
    const value =
      typeof wanted === 'number' || isDecimal(wanted)
        ? readNumber(wanted)
        : readString(wanted, MAX_LABEL);
    const measure = readMeasure(item);
    if (!label || value === undefined || !measure) return undefined;
    const change =
      item.change === undefined ? undefined : readString(resolve(item.change), MAX_LABEL);
    if (item.change !== undefined && !change) return undefined;
    const trend = TRENDS.find((option) => option === item.trend);
    if (item.trend !== undefined && !trend) return undefined;
    return {
      label,
      value,
      ...measure,
      ...(change ? { change } : {}),
      ...(trend ? { trend } : {}),
    };
  });

const readChart = (raw: Raw, resolve: Resolve): ChartData | undefined => {
  const { kind } = raw;
  if (kind !== 'bar' && kind !== 'line') return undefined;
  const title = readString(resolve(raw.title), MAX_TITLE);
  const summary = readString(resolve(raw.summary), MAX_SUMMARY);
  const measure = readMeasure(raw);
  // A year is a label too.
  const labels = readAll(resolve(raw.labels), 1, MAX_LABELS[kind], (label) =>
    readString(typeof label === 'number' ? String(label) : label, MAX_LABEL)
  );
  if (!title || !summary || !measure || !labels) return undefined;
  const series = readAll(resolve(raw.series), 1, MAX_SERIES, (item) => {
    if (!isObject(item)) return undefined;
    const label = readString(resolve(item.label), MAX_LABEL);
    const values = readAll(resolve(item.values), labels.length, labels.length, (value) =>
      value === null ? null : readNumber(value)
    );
    return label && values ? { label, values } : undefined;
  });
  return series && { kind, title, summary, labels, series, ...measure };
};

/** One of the catalog's data components, or undefined when it breaks the contract. */
export const readWorkComponent = (raw: Raw, resolve: Resolve): WorkNode | undefined => {
  switch (raw.component) {
    case 'Table': {
      const table = readTable(raw, resolve);
      return table && { type: 'table', table };
    }
    case 'Stats': {
      const items = readStats(raw, resolve);
      return items && { type: 'stats', items };
    }
    case 'Chart': {
      const chart = readChart(raw, resolve);
      return chart && { type: 'chart', chart };
    }
    case 'Source': {
      const label = readString(resolve(raw.label), MAX_TITLE);
      return label ? { type: 'source', label } : undefined;
    }
    default:
      return undefined;
  }
};

/** The numbers behind a chart as a table: one row per label, one column per series. */
export const chartTable = (chart: ChartData, labelColumn: string): TableData => {
  const { unit, currency } = chart;
  const measure: Measure = { ...(unit ? { unit } : {}), ...(currency ? { currency } : {}) };
  return {
    title: chart.title,
    columns: [
      { label: labelColumn, numeric: false },
      ...chart.series.map(({ label }) => ({ label, numeric: true, ...measure })),
    ],
    rows: chart.labels.map((label, index) => [
      label,
      ...chart.series.map(({ values }) => values[index]),
    ]),
  };
};

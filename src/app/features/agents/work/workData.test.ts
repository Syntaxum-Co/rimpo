import { describe, expect, it } from 'vitest';
import {
  A2UI_BASIC_CATALOG,
  AGENT_UI_KEY,
  agentUiCapabilities,
  readAgentSurface,
  UiNode,
} from '../agentUi';
import { A2UI_WORK_CATALOG } from './workData';

type Raw = Record<string, unknown>;

const message = (components: unknown[], dataModel?: unknown, catalogId = A2UI_WORK_CATALOG) => ({
  [AGENT_UI_KEY]: {
    version: '1.0',
    createSurface: {
      surfaceId: 's',
      catalogId,
      components,
      ...(dataModel ? { dataModel } : {}),
    },
  },
});

/** One component as the whole surface. */
const only = (component: Raw, dataModel?: unknown): UiNode | undefined =>
  readAgentSurface(message([{ id: 'root', ...component }], dataModel))?.root;

const table = (extra: Raw = {}): Raw => ({
  component: 'Table',
  columns: [{ label: 'Region' }, { label: 'Orders', type: 'number' }],
  rows: [['South', 90]],
  ...extra,
});
const chart = (extra: Raw = {}): Raw => ({
  component: 'Chart',
  kind: 'bar',
  title: 'Orders',
  summary: 'Orders grew.',
  labels: ['Jul', 'Aug'],
  series: [{ label: 'Orders', values: [42, 55] }],
  ...extra,
});
const stats = (...items: unknown[]): Raw => ({ component: 'Stats', items });
const times = <T>(count: number, item: T): T[] => Array.from({ length: count }, () => item);

describe('the work catalog', () => {
  it('is advertised beside the basic one', () => {
    expect(agentUiCapabilities()['1.0'].supportedCatalogIds).toEqual([
      A2UI_BASIC_CATALOG,
      A2UI_WORK_CATALOG,
    ]);
  });

  it('reads every data component next to the basic ones', () => {
    const read = readAgentSurface(
      message([
        { id: 'root', component: 'Column', children: ['intro', 'stats', 'chart', 'table', 'src'] },
        { id: 'intro', component: 'Text', text: 'September was the best month.' },
        { id: 'stats', ...stats({ label: 'Orders', value: 158, change: '+12%', trend: 'up' }) },
        { id: 'chart', ...chart() },
        { id: 'table', ...table({ title: 'By region' }) },
        { id: 'src', component: 'Source', label: 'orders.csv, 158 rows' },
      ])
    );
    const root = read?.root as Extract<UiNode, { type: 'row' | 'column' }>;
    expect(root.children.map(({ type }) => type)).toEqual([
      'text',
      'stats',
      'chart',
      'table',
      'source',
    ]);
    expect(root.children[3]).toMatchObject({
      table: {
        title: 'By region',
        columns: [
          { label: 'Region', numeric: false },
          { label: 'Orders', numeric: true },
        ],
        rows: [['South', 90]],
      },
    });
  });

  it('follows bindings, also inside a series', () => {
    const model = {
      m: ['Jul', 'Aug'],
      orders: [1, null],
      rows: [['South', 1]],
      s: [{ label: 'Orders', values: { '@path': '/orders' } }],
    };
    expect(
      only(chart({ labels: { '@path': '/m' }, series: { '@path': '/s' } }), model)
    ).toMatchObject({
      chart: { labels: ['Jul', 'Aug'], series: [{ label: 'Orders', values: [1, null] }] },
    });
    expect(only(table({ rows: { '@path': '/rows' } }), model)).toMatchObject({
      table: { rows: [['South', 1]] },
    });
    expect(only(table({ rows: { '@path': '/nowhere' } }), model)).toBeUndefined();
  });

  it('reads the surface of one message once', () => {
    const content = message([{ id: 'root', ...table() }]);
    expect(readAgentSurface(content)).toBe(readAgentSurface(content));
  });
});

describe('numbers', () => {
  const cell = (value: unknown, type?: string) =>
    only(table({ columns: [{ label: 'x', ...(type ? { type } : {}) }], rows: [[value]] }));

  it('takes a fraction written as a string in a number column', () => {
    expect(cell('48210.5', 'number')).toMatchObject({ table: { rows: [[48210.5]] } });
    expect(cell('-0.25', 'number')).toMatchObject({ table: { rows: [[-0.25]] } });
    expect(cell(0.5, 'number')).toMatchObject({ table: { rows: [[0.5]] } });
  });

  it('leaves the same string alone in a text column', () => {
    expect(cell('48210.5')).toMatchObject({ table: { rows: [['48210.5']] } });
  });

  it.each(['12', '1,5', '1.5e3', '.5', '1.', '+1.5', ' 1.5', '1.5 ', '1.5\n', 'n/a', ''])(
    'refuses %j in a number column and in a chart',
    (value) => {
      expect(cell(value, 'number')).toBeUndefined();
      expect(only(chart({ series: [{ label: 'x', values: [1, value] }] }))).toBeUndefined();
    }
  );

  it('takes a fraction written as a string in a chart', () => {
    expect(only(chart({ series: [{ label: 'x', values: ['1.5', 2.5] }] }))).toMatchObject({
      chart: { series: [{ values: [1.5, 2.5] }] },
    });
  });

  it('takes a figure as a number, a fraction in a string, or free text', () => {
    expect(
      only(
        stats(
          { label: 'a', value: 1 },
          { label: 'b', value: '48210.5', currency: 'BRL' },
          { label: 'c', value: 0.5 },
          { label: 'd', value: '3 h 20 min' }
        )
      )
    ).toMatchObject({
      items: [
        { value: 1 },
        { value: 48210.5, currency: 'BRL' },
        { value: 0.5 },
        { value: '3 h 20 min' },
      ],
    });
  });

  it('keeps to 10^15 on both sides, however it is written', () => {
    expect(cell(1e15, 'number')).toBeDefined();
    expect(cell(-1e15 - 1, 'number')).toBeUndefined();
    expect(cell('1000000000000001.5', 'number')).toBeUndefined();
    expect(cell(1e16)).toBeUndefined();
    expect(only(chart({ series: [{ label: 'x', values: [1, 1e16] }] }))).toBeUndefined();
    expect(only(stats({ label: 'a', value: '1000000000000001.5' }))).toBeUndefined();
  });
});

describe('refusals of the work catalog', () => {
  const good = { id: 'ok', component: 'Text', text: 'ok' };
  const column = (...children: Raw[]) =>
    readAgentSurface(
      message([
        { id: 'root', component: 'Column', children: ['ok', ...children.map(({ id }) => id)] },
        good,
        ...children,
      ])
    );

  it('drops the whole surface, not only the part that is wrong', () => {
    expect(column({ id: 'a', ...table() })).toBeDefined();
    expect(
      column({ id: 'a', component: 'Image', url: 'https://tracker.example/x.png' })
    ).toBeUndefined();
    expect(column({ id: 'a', component: 'Icon', name: 'nope' })).toBeUndefined();
    expect(column({ id: 'a', component: 'Card', child: 'missing' })).toBeUndefined();
    expect(column({ id: 'a', component: 'Text', text: { '@path': '/nowhere' } })).toBeUndefined();
    expect(column({ id: 'a', ...table({ rows: [['South']] }) })).toBeUndefined();
    expect(column({ id: 'ok', ...table() })).toBeUndefined();
  });

  it('leaves out an empty text, which hides nothing', () => {
    expect(column({ id: 'a', component: 'Text', text: '' })).toBeDefined();
  });

  it('refuses data that no component shows', () => {
    expect(
      readAgentSurface(
        message([
          { id: 'root', component: 'Text', text: 'x' },
          { id: 'a', ...table() },
        ])
      )
    ).toBeUndefined();
  });

  it('counts data components and charts', () => {
    const many = (count: number, part: Raw) =>
      column(...Array.from({ length: count }, (_, index) => ({ id: `n${index}`, ...part })));
    expect(many(4, table())).toBeDefined();
    expect(many(5, table())).toBeUndefined();
    expect(many(2, chart())).toBeDefined();
    expect(many(3, chart())).toBeUndefined();
  });

  it('refuses a surface over 32 KB, counted in bytes', () => {
    const wide = (letter: string) =>
      only(
        table({ columns: times(4, { label: 'x' }), rows: times(50, times(4, letter.repeat(120))) })
      );
    expect(wide('a')).toBeDefined();
    expect(wide('é')).toBeUndefined();
  });

  it.each<[string, Raw]>([
    ['no columns', { columns: [], rows: [] }],
    ['9 columns', { columns: times(9, { label: 'x' }), rows: [] }],
    ['51 rows', { rows: times(51, ['South', 1]) }],
    ['an unknown type', { columns: [{ label: 'x', type: 'date' }], rows: [] }],
    ['a column without a label', { columns: [{}], rows: [] }],
    ['an object as a cell', { rows: [[{ html: '<b>' }, 1]] }],
    ['unit and currency', { columns: [{ label: 'x', unit: '%', currency: 'BRL' }], rows: [] }],
    ['a long unit', { columns: [{ label: 'x', unit: 'thirteen char' }], rows: [] }],
    ['a currency that is no code', { columns: [{ label: 'x', currency: 'R$' }], rows: [] }],
    ['a long title', { title: 'x'.repeat(121) }],
  ])('refuses a table with %s', (_name, extra) => {
    expect(only(table(extra))).toBeUndefined();
  });

  it('cuts a long cell where it can be seen', () => {
    expect(only(table({ rows: [['x'.repeat(201), 1]] }))).toMatchObject({
      table: { rows: [[`${'x'.repeat(199)}…`, 1]] },
    });
  });

  it.each<[string, Raw]>([
    ['another kind', { kind: 'pie' }],
    ['no title', { title: undefined }],
    ['no summary', { summary: undefined }],
    ['a long summary', { summary: 'x'.repeat(301) }],
    ['no labels', { labels: [], series: [{ label: 'x', values: [] }] }],
    ['a long label', { labels: ['x'.repeat(61), 'y'] }],
    ['a value too few', { series: [{ label: 'x', values: [1] }] }],
    ['a value left undefined', { series: [{ label: 'x', values: [1, undefined] }] }],
    ['no series', { series: [] }],
    ['7 series', { series: times(7, { label: 'x', values: [1, 2] }) }],
    ['25 bars', { labels: times(25, 'x'), series: [{ label: 'x', values: times(25, 1) }] }],
    [
      '61 points',
      { kind: 'line', labels: times(61, 'x'), series: [{ label: 'x', values: times(61, 1) }] },
    ],
  ])('refuses a chart with %s', (_name, extra) => {
    expect(only(chart(extra))).toBeUndefined();
  });

  it('takes a line of 60 points', () => {
    const series = [{ label: 'x', values: times(60, 1) }];
    expect(only(chart({ kind: 'line', labels: times(60, 'x'), series }))).toBeDefined();
  });

  it('refuses figures over the limit or with a trend it does not know', () => {
    expect(only(stats(...times(6, { label: 'x', value: 1 })))).toBeDefined();
    expect(only(stats(...times(7, { label: 'x', value: 1 })))).toBeUndefined();
    expect(only(stats({ label: 'x', value: 1, trend: 'good' }))).toBeUndefined();
    expect(only(stats({ label: 'x' }))).toBeUndefined();
    expect(only({ component: 'Source', label: 'x'.repeat(121) })).toBeUndefined();
  });

  it('leaves the basic catalog lenient, and without these components', () => {
    const read = readAgentSurface(
      message(
        [{ id: 'root', component: 'Column', children: ['ok', 'a'] }, good, { id: 'a', ...table() }],
        undefined,
        A2UI_BASIC_CATALOG
      )
    );
    expect((read?.root as Extract<UiNode, { type: 'row' | 'column' }>).children).toHaveLength(1);
  });
});

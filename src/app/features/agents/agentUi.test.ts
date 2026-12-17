import { describe, expect, it } from 'vitest';
import {
  A2UI_BASIC_CATALOG,
  AGENT_UI_KEY,
  AgentSurface,
  buildAgentUiAction,
  readAgentSurface,
  UiNode,
} from './agentUi';

const surface = (components: unknown[], dataModel?: unknown, extra: object = {}) => ({
  [AGENT_UI_KEY]: {
    version: '1.0',
    createSurface: {
      surfaceId: 'overview',
      catalogId: A2UI_BASIC_CATALOG,
      components,
      ...(dataModel ? { dataModel } : {}),
      ...extra,
    },
  },
});

const rootOf = (read: AgentSurface | undefined): UiNode => {
  if (!read) throw new Error('no surface');
  return read.root;
};

const texts = (node: UiNode): string[] => {
  switch (node.type) {
    case 'text':
      return [node.text];
    case 'row':
    case 'column':
    case 'list':
      return node.children.flatMap(texts);
    case 'card':
    case 'button':
      return texts(node.child);
    default:
      return [];
  }
};

describe('readAgentSurface', () => {
  it('resolves a card with bindings and a list template', () => {
    const read = readAgentSurface(
      surface(
        [
          { id: 'root', component: 'Card', child: 'col' },
          { id: 'col', component: 'Column', children: ['title', 'items', 'ask'] },
          { id: 'title', component: 'Text', text: '### Suas pendências' },
          { id: 'items', component: 'List', children: { componentId: 'item', path: '/cases' } },
          { id: 'item', component: 'Row', children: ['icon', 'name', 'count'] },
          { id: 'icon', component: 'Icon', name: 'mail' },
          { id: 'name', component: 'Text', text: { '@path': 'team' } },
          { id: 'count', component: 'Text', text: { '@path': 'open' }, variant: 'caption' },
          {
            id: 'ask',
            component: 'Button',
            variant: 'primary',
            child: 'ask_label',
            action: {
              event: {
                name: 'ask',
                context: { prompt: { '@path': '/next' }, team: 'juridico', bad: { x: 1 } },
              },
            },
          },
          { id: 'ask_label', component: 'Text', text: 'Ver atrasados' },
        ],
        {
          cases: [
            { team: 'Jurídico', open: 3 },
            { team: 'Financeiro', open: 0 },
          ],
          next: 'Quais casos estão atrasados?',
        }
      )
    );
    expect(read?.surfaceId).toBe('overview');
    expect(texts(rootOf(read))).toEqual([
      'Suas pendências',
      'Jurídico',
      '3',
      'Financeiro',
      '0',
      'Ver atrasados',
    ]);
    const col = (rootOf(read) as Extract<UiNode, { type: 'card' }>).child as Extract<
      UiNode,
      { type: 'row' | 'column' }
    >;
    expect(col.children[0]).toMatchObject({ type: 'text', variant: 'heading', bold: true });
    const button = col.children[2] as Extract<UiNode, { type: 'button' }>;
    expect(button.action).toEqual({
      name: 'ask',
      context: { prompt: 'Quais casos estão atrasados?', team: 'juridico' },
    });
  });

  it('leaves out what is outside the catalog or the limits', () => {
    const read = readAgentSurface(
      surface([
        { id: 'root', component: 'Column', children: ['ok', 'img', 'field', 'loop', 'nested'] },
        { id: 'ok', component: 'Text', text: 'ok' },
        { id: 'img', component: 'Image', url: 'https://tracker.example/pixel.png' },
        { id: 'field', component: 'TextField', label: 'x' },
        { id: 'loop', component: 'Card', child: 'loop' },
        {
          id: 'nested',
          component: 'Button',
          child: 'inner',
          action: { event: { name: 'outer' } },
        },
        { id: 'inner', component: 'Button', child: 'ok', action: { event: { name: 'inner' } } },
      ])
    );
    // The outer button has only a button inside, so it goes too.
    expect(texts(rootOf(read))).toEqual(['ok']);
  });

  it('gives nothing for a surface it cannot draw', () => {
    expect(readAgentSurface(undefined)).toBeUndefined();
    expect(readAgentSurface({ body: 'x' })).toBeUndefined();
    expect(readAgentSurface(surface([{ id: 'other', component: 'Text', text: 'x' }]))).toBe(
      undefined
    );
    expect(
      readAgentSurface({
        [AGENT_UI_KEY]: { version: '0.9', createSurface: { surfaceId: 'a', components: [] } },
      })
    ).toBeUndefined();
    expect(
      readAgentSurface(
        surface([{ id: 'root', component: 'Text', text: 'x' }], undefined, {
          catalogId: 'https://evil.example/catalog.json',
        })
      )
    ).toBeUndefined();
    // A button whose action is not an agent event (a renderer-side function) is not drawn.
    expect(
      readAgentSurface(
        surface([
          {
            id: 'root',
            component: 'Button',
            child: 't',
            action: { functionCall: { call: 'openUrl' } },
          },
          { id: 't', component: 'Text', text: 'Abrir' },
        ])
      )
    ).toBeUndefined();
  });

  it('caps a template repeated over a long list', () => {
    const read = readAgentSurface(
      surface(
        [
          { id: 'root', component: 'List', children: { componentId: 't', path: '/rows' } },
          { id: 't', component: 'Text', text: { '@path': 'v' } },
        ],
        { rows: Array.from({ length: 500 }, (_, i) => ({ v: `r${i}` })) }
      )
    );
    expect(texts(rootOf(read))).toHaveLength(50);
  });
});

describe('buildAgentUiAction', () => {
  it('carries the A2UI action and references the message', () => {
    const content = buildAgentUiAction(
      '$card',
      'overview',
      'ask',
      { name: 'ask', context: { prompt: 'Quais?' } },
      new Date('2026-12-17T10:00:00Z')
    );
    expect(content).toEqual({
      version: 1,
      action: 'ask',
      [AGENT_UI_KEY]: {
        version: '1.0',
        action: {
          name: 'ask',
          surfaceId: 'overview',
          sourceComponentId: 'ask',
          timestamp: '2026-12-17T10:00:00.000Z',
          context: { prompt: 'Quais?' },
        },
      },
      'm.relates_to': { rel_type: 'm.reference', event_id: '$card' },
    });
  });
});

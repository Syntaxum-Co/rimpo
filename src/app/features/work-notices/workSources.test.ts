import { describe, expect, it } from 'vitest';
import { MatrixEvent } from 'matrix-js-sdk';
import { MAX_WORK_SOURCES, readWorkSources, WORK_SOURCES_EVENT } from './workSources';

const BRIDGE = '@hookshot:example.org';

const state = (type: string, content: Record<string, unknown>) =>
  new MatrixEvent({ type, state_key: '', sender: '@admin:example.org', content });
const sources = (accounts: unknown, version: unknown = 1) =>
  state(WORK_SOURCES_EVENT, { version, accounts });
const levels = (content: Record<string, unknown> = { users_default: 0, state_default: 50 }) =>
  state('m.room.power_levels', content);

describe('accounts trusted for work notices', () => {
  it('reads the list, each account once', () => {
    expect(readWorkSources(sources([BRIDGE, BRIDGE, '@hook_ci:example.org']), levels())).toEqual([
      BRIDGE,
      '@hook_ci:example.org',
    ]);
  });

  it('trusts no one without the event, or when it is emptied or malformed', () => {
    expect(readWorkSources(undefined, levels())).toEqual([]);
    expect(readWorkSources(state(WORK_SOURCES_EVENT, {}), levels())).toEqual([]);
    expect(readWorkSources(sources([BRIDGE], 2), levels())).toEqual([]);
    expect(readWorkSources(sources(BRIDGE), levels())).toEqual([]);
    expect(
      readWorkSources(sources(['hookshot', 7, '@*:example.org\n', '#a:b.c']), levels())
    ).toEqual([]);
  });

  it('ignores the list where any member could write it', () => {
    const list = sources([BRIDGE]);
    expect(readWorkSources(list, undefined)).toEqual([]);
    expect(readWorkSources(list, levels({ users_default: 0, state_default: 0 }))).toEqual([]);
    expect(readWorkSources(list, levels({ users_default: 50, state_default: 50 }))).toEqual([]);
    expect(
      readWorkSources(list, levels({ state_default: 50, events: { [WORK_SOURCES_EVENT]: 0 } }))
    ).toEqual([]);
    expect(
      readWorkSources(list, levels({ state_default: 0, events: { [WORK_SOURCES_EVENT]: 100 } }))
    ).toEqual([BRIDGE]);
  });

  it('keeps a bounded number of accounts', () => {
    const many = Array.from({ length: 40 }, (_, index) => `@bot${index}:example.org`);
    expect(readWorkSources(sources(many), levels())).toHaveLength(MAX_WORK_SOURCES);
  });
});

import { describe, expect, it } from 'vitest';
import {
  changeTemplates,
  describeTemplate,
  hasChange,
  MAX_TEMPLATES,
  parseTemplates,
  searchTemplates,
  Template,
} from './templateList';

const template = (id: string, ts = 1, extra: Partial<Template> = {}): Template => ({
  id,
  body: `Text ${id}`,
  updated_ts: ts,
  ...extra,
});

describe('message templates', () => {
  it('adds, changes and removes', () => {
    let content = changeTemplates(undefined, { put: template('a') });
    content = changeTemplates(content, { put: template('b', 2) });
    content = changeTemplates(content, { put: template('a', 3, { body: 'New' }) });
    expect(parseTemplates(content).map(({ body }) => body)).toEqual(['New', 'Text b']);
    expect(parseTemplates(changeTemplates(content, { remove: 'a', ts: 4 }))).toEqual([
      template('b', 2),
    ]);
  });

  it('refuses what is too long or too much, and keeps the rest', () => {
    const items = Array.from({ length: MAX_TEMPLATES }, (_, i) => template(`${i}`));
    const full = { version: 1, items };
    expect(() => changeTemplates(full, { put: template('new') })).toThrow('full');
    expect(changeTemplates(full, { put: template('0', 5) }).items).toHaveLength(MAX_TEMPLATES);
    expect(() =>
      changeTemplates(undefined, { put: template('a', 1, { body: 'x'.repeat(8001) }) })
    ).toThrow('too_long');
    const big = {
      version: 1,
      items: Array.from({ length: 3 }, (_, i) => template(`${i}`, 1, { body: '語'.repeat(6000) })),
    };
    expect(() =>
      changeTemplates(big, { put: template('new', 1, { body: '語'.repeat(6000) }) })
    ).toThrow('full');
  });

  it('ignores malformed data and never overwrites a newer format', () => {
    expect(parseTemplates(null)).toEqual([]);
    expect(parseTemplates({ version: 1, items: 'x' })).toEqual([]);
    const items = [
      null,
      7,
      { id: 'a' },
      template('b'),
      template('b'),
      { ...template('c'), body: 1 },
    ];
    expect(parseTemplates({ version: 1, items })).toEqual([template('b')]);
    expect(parseTemplates({ version: 1, items: [{ ...template('b'), name: 9 }] })).toEqual([
      template('b'),
    ]);
    expect(parseTemplates({ version: 2, items })).toEqual([]);
    expect(() => changeTemplates({ version: 2, items }, { put: template('a') })).toThrow('newer');
  });

  it('settles two devices: the later change to a template wins', () => {
    // The other device's list, without what was done here.
    const theirs = { version: 1, items: [template('a', 5, { body: 'Theirs' })] };
    const mine = { put: template('b', 4) };
    expect(hasChange(theirs, mine)).toBe(false);
    expect(parseTemplates(changeTemplates(theirs, mine))).toHaveLength(2);
    expect(hasChange(theirs, { put: template('a', 4) })).toBe(true);
    expect(hasChange(theirs, { remove: 'a', ts: 4 })).toBe(true);
    expect(changeTemplates(theirs, { remove: 'a', ts: 4 }).items).toHaveLength(1);
    expect(hasChange(theirs, { remove: 'a', ts: 6 })).toBe(false);
  });

  it('names a template by its first line, and finds it by its text', () => {
    expect(describeTemplate(template('a', 1, { body: '\nHello Ana,\n\nthank  you' }))).toEqual({
      title: 'Hello Ana,',
      preview: 'thank you',
    });
    const items = [template('a', 1, { name: 'Welcome' }), template('b')];
    expect(describeTemplate(items[0])).toEqual({ title: 'Welcome', preview: 'Text a' });
    expect(searchTemplates(items, 'TEXT wel')).toEqual([items[0]]);
    expect(searchTemplates(items, '')).toEqual(items);
  });
});

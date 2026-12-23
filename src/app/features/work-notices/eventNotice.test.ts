import { describe, expect, it } from 'vitest';
import { EVENT_KEY, eventPreview, readEventNotice } from './eventNotice';

const EVENT = {
  version: 1,
  source: 'Billing',
  title: 'Payment refused',
  status: 'failed',
  facts: [
    { label: 'Customer', value: 'Northwind' },
    { label: 'Amount', value: '€ 1,240.00' },
  ],
  link: 'https://pay.example.org/charges/42',
  time: '2026-12-23T13:00:00Z',
};
const read = (event: unknown) =>
  readEventNotice({ msgtype: 'm.notice', body: 'Billing · Failed', [EVENT_KEY]: event });

describe('readEventNotice', () => {
  it('reads what the Gateway writes', () => {
    expect(read(EVENT)).toEqual({
      source: 'Billing',
      title: 'Payment refused',
      status: 'failed',
      facts: EVENT.facts,
      link: EVENT.link,
      time: Date.UTC(2026, 11, 23, 13),
    });
  });

  it('needs only a source and a title', () => {
    expect(read({ version: 1, source: 'Forms', title: 'New answer 👩‍💻' })).toEqual({
      source: 'Forms',
      title: 'New answer 👩‍💻',
      facts: [],
    });
  });

  it('leaves other messages alone', () => {
    expect(readEventNotice(undefined)).toBeUndefined();
    expect(readEventNotice({ msgtype: 'm.text', body: 'Hello' })).toBeUndefined();
  });

  it.each<[string, Record<string, unknown>]>([
    ['another version', { version: 2 }],
    ['a version as text', { version: '1' }],
    ['a field it does not know', { html: '<b>Hi</b>' }],
    ['no title', { title: undefined }],
    ['an empty title', { title: '  ' }],
    ['a long title', { title: 'x'.repeat(201) }],
    ['a title that is not text', { title: { toString: 'x' } }],
    ['reversed text', { title: 'invoice\u202Efdp.exe' }],
    ['an isolate', { source: 'Bill\u2066ing' }],
    ['a line break', { source: 'Billing\nAdmin' }],
    ['a zero-width space', { title: 'pay\u200Bpal' }],
    ['an unknown status', { status: 'exploded' }],
    ['a status from the prototype', { status: 'toString' }],
    ['facts that are not a list', { facts: { 0: EVENT.facts[0] } }],
    ['too many facts', { facts: Array(9).fill(EVENT.facts[0]) }],
    ['a fact with more in it', { facts: [{ label: 'a', value: 'b', link: 'https://x.org/' }] }],
    ['a fact without value', { facts: [{ label: 'a' }] }],
    ['a fact with a number', { facts: [{ label: 'a', value: 3 }] }],
    // eslint-disable-next-line no-script-url
    ['a script link', { link: 'javascript:alert(1)' }],
    ['a plain link', { link: 'http://pay.example.org/' }],
    ['a link with an account', { link: 'https://bank.example@evil.example/' }],
    ['a host that looks like another', { link: 'https://\u0440aypal.example/' }],
    ['a link the browser would rewrite', { link: 'https://pay.example.org\\@evil.example/' }],
    ['a link that is too long', { link: `https://example.org/${'x'.repeat(2048)}` }],
    ['a time in words', { time: 'yesterday' }],
    ['a time that does not exist', { time: '2026-13-41T10:00:00Z' }],
    ['a time without zone', { time: '2026-12-23T10:00:00' }],
  ])('shows the text when there is %s', (_, change) => {
    expect(read({ ...EVENT, ...change })).toBeUndefined();
  });

  it.each([[null], ['x'], [[EVENT]], [1]])('shows the text when the event is %j', (event) => {
    expect(read(event)).toBeUndefined();
  });
});

describe('eventPreview', () => {
  const event = { version: 1, source: 'Billing', title: 'Card declined', status: 'failed' };
  const translate = (key: string) => (key === 'WorkNotices.event.failed' ? 'Falhou' : key);

  it("says the status in the reader's language", () => {
    const content = { body: 'Billing · Failed · Card declined\nPlan: Pro', [EVENT_KEY]: event };
    expect(eventPreview(content, translate)).toBe('Billing · Falhou · Card declined');
  });

  it('leaves out a status that is not there', () => {
    const rest = { version: 1, source: 'Billing', title: 'Card declined' };
    const content = { body: 'Billing · Card declined', [EVENT_KEY]: rest };
    expect(eventPreview(content, translate)).toBe('Billing · Card declined');
  });

  it("refuses an event that says something else than the message's text", () => {
    const content = { body: 'See you tomorrow', [EVENT_KEY]: event };
    expect(eventPreview(content, translate)).toBeUndefined();
  });
});

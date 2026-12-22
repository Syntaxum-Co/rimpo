import { describe, expect, it } from 'vitest';
import {
  MAX_SAVED,
  parseSavedMessages,
  SavedMessagesFullError,
  updateSavedMessages,
} from './savedMessageList';

const message = (id: string) => ({ room_id: '!r:x', event_id: `$${id}` });

describe('saved messages', () => {
  it('puts the newest first, once, and removes', () => {
    let content = updateSavedMessages(undefined, message('a'), true);
    content = updateSavedMessages(content, message('b'), true);
    content = updateSavedMessages(content, message('a'), true);
    expect(content).toEqual({ version: 1, items: [message('a'), message('b')] });
    expect(updateSavedMessages(content, message('a'), false).items).toEqual([message('b')]);
  });

  it('stores nothing but the two IDs', () => {
    const extra = { ...message('a'), body: 'secret' };
    expect(updateSavedMessages(undefined, extra, true).items).toEqual([message('a')]);
  });

  it('refuses to push out what is saved', () => {
    const items = Array.from({ length: MAX_SAVED }, (_, i) => message(`${i}`));
    const content = { version: 1, items };
    expect(() => updateSavedMessages(content, message('new'), true)).toThrow(
      SavedMessagesFullError
    );
    expect(updateSavedMessages(content, message('0'), true).items).toHaveLength(MAX_SAVED);
  });

  it('ignores malformed data and never overwrites a newer format', () => {
    expect(parseSavedMessages(null)).toEqual([]);
    expect(parseSavedMessages({ version: 1, items: 'x' })).toEqual([]);
    const items = [null, { room_id: 1 }, message('a'), { room_id: '!r:x', event_id: 'a' }];
    expect(parseSavedMessages({ version: 1, items })).toEqual([message('a')]);
    expect(parseSavedMessages({ version: 2, items })).toEqual([]);
    expect(() => updateSavedMessages({ version: 2, items }, message('b'), true)).toThrow();
  });
});

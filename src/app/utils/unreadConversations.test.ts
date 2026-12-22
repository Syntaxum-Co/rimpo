import { describe, expect, it } from 'vitest';
import { unreadConversations } from './unreadConversations';

describe('unreadConversations', () => {
  it('counts conversations, not messages, and keeps what needs you', () => {
    expect(unreadConversations({ total: 9, highlight: 2, from: new Set(['a', 'b']) })).toEqual({
      total: 2,
      highlight: 2,
    });
  });

  it('counts a conversation whose messages the server does not count', () => {
    expect(unreadConversations({ total: 0, highlight: 0, from: new Set(['a']) }).total).toBe(1);
    expect(unreadConversations({ total: 0, highlight: 0, from: null }).total).toBe(1);
  });
});

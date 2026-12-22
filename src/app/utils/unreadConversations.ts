import type { Unread } from '../../types/matrix/room';

/**
 * An unread count for a list: how many of its conversations have something new, as its Unread
 * filter says, not how many messages. A conversation's own badge counts messages.
 */
export const unreadConversations = (unread: Unread): Pick<Unread, 'total' | 'highlight'> => ({
  total: unread.from?.size ?? 1,
  highlight: unread.highlight,
});

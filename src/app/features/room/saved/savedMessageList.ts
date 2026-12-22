/**
 * Messages a person saved for later: private account data, so it follows them to every device
 * and nobody else in the room can tell. It holds IDs only. The text is read from the room when
 * the list opens, so a deleted message is gone from here too, and encrypted text never leaves
 * its room.
 */
export const SAVED_MESSAGES_EVENT = 'com.rimpo.saved_messages';
const VERSION = 1;
/** Account data is one event, and servers limit its size; this stays far below it. */
export const MAX_SAVED = 200;
const MAX_ID_LENGTH = 255;

export type SavedMessage = { room_id: string; event_id: string };
/** Newest first. */
export type SavedMessagesContent = { version: number; items: SavedMessage[] };

const isId = (value: unknown, sigil: string): value is string =>
  typeof value === 'string' && value.startsWith(sigil) && value.length <= MAX_ID_LENGTH;

const isSame = (a: SavedMessage, b: SavedMessage) =>
  a.room_id === b.room_id && a.event_id === b.event_id;

/** Reads the list; other clients and older versions may have written anything. */
export const parseSavedMessages = (content: unknown): SavedMessage[] => {
  const { version, items } = (content ?? {}) as Partial<SavedMessagesContent>;
  if (version !== VERSION || !Array.isArray(items)) return [];
  const saved: SavedMessage[] = [];
  items.forEach((item) => {
    if (!isId(item?.room_id, '!') || !isId(item?.event_id, '$')) return;
    const entry = { room_id: item.room_id, event_id: item.event_id };
    if (saved.length < MAX_SAVED && !saved.some((other) => isSame(other, entry))) saved.push(entry);
  });
  return saved;
};

export const isSavedMessage = (items: SavedMessage[], message: SavedMessage): boolean =>
  items.some((item) => isSame(item, message));

export class SavedMessagesFullError extends Error {}

/** Whether a list written by a newer app version would be lost by writing this one. */
const isNewer = (content: unknown): boolean => {
  const version = (content as Partial<SavedMessagesContent> | undefined)?.version;
  return typeof version === 'number' && version > VERSION;
};

/** The list with a message added or removed. Throws rather than dropping something saved. */
export const updateSavedMessages = (
  content: unknown,
  target: SavedMessage,
  save: boolean
): SavedMessagesContent => {
  if (isNewer(content)) throw new Error('Saved messages were written by a newer version');
  // Only the two IDs are stored, whatever else the caller holds.
  const message: SavedMessage = { room_id: target.room_id, event_id: target.event_id };
  const items = parseSavedMessages(content).filter((item) => !isSame(item, message));
  if (save) {
    if (items.length >= MAX_SAVED) throw new SavedMessagesFullError();
    items.unshift(message);
  }
  return { version: VERSION, items };
};

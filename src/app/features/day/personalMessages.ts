import {
  EventStatus,
  IContent,
  MatrixClient,
  MatrixError,
  MatrixEvent,
  MatrixEventEvent,
  RelationType,
  Room,
  RoomEvent,
} from 'matrix-js-sdk';
import type { QueryClient } from '@tanstack/react-query';
import { chooseNotesRoom } from '../notes/notesRoom';
import type { EventRef } from './accountList';

/** A message of the person to themselves, with its last change. */
export type PersonalMessage = {
  original: IContent;
  content: IContent;
  /** The event that says so: the message, or its last edit. */
  version: string;
  ts: number;
};
export type LoadedMessage = { message?: PersonalMessage; state: 'ready' | 'locked' | 'gone' };

type Edit = { version: string; ts: number; content: IContent };

const QUERY = 'rimpo-personal';
const MAX_AT_ONCE = 6;

export const personalQueryKey = ({ room_id: room, event_id: event }: EventRef) => [
  QUERY,
  room,
  event,
];

// Edits that arrived while the app runs, or that this device sent, which a slower answer of the
// server may not have yet.
const recent = new WeakMap<MatrixClient, Map<string, Edit>>();
const editsOf = (mx: MatrixClient): Map<string, Edit> => {
  const known = recent.get(mx) ?? new Map<string, Edit>();
  recent.set(mx, known);
  return known;
};

let running = 0;
const waiting: (() => void)[] = [];
/** A long list doesn't ask for everything at the same time. */
const inTurn = async <T>(work: () => Promise<T>): Promise<T> => {
  if (running >= MAX_AT_ONCE) {
    await new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  }
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
};

const withEdit = (
  { event_id: original }: EventRef,
  loaded: LoadedMessage,
  edit: Edit | undefined
): LoadedMessage => {
  const { message } = loaded;
  if (!message || !edit) return loaded;
  // Any edit is later than the message, whose time may be from this device's clock.
  const comparable = message.version !== original && message.version !== edit.version;
  if (comparable && edit.ts < message.ts) return loaded;
  return { state: 'ready', message: { ...message, ...edit } };
};

const newContent = (event: MatrixEvent): IContent | undefined => {
  if (event.isRedacted() || event.isDecryptionFailure()) return undefined;
  const content = event.getOriginalContent()['m.new_content'];
  return typeof content === 'object' && content !== null ? content : undefined;
};

const clients = new WeakMap<MatrixClient, QueryClient>();
/** Its keys may still be on their way: the SDK tries again when they come, and so does the list. */
const readAgainWithKeys = (mx: MatrixClient, ref: EventRef, event: MatrixEvent) => {
  const again = () => {
    if (event.isDecryptionFailure()) return;
    event.off(MatrixEventEvent.Decrypted, again);
    clients.get(mx)?.invalidateQueries({ queryKey: personalQueryKey(ref) });
  };
  event.on(MatrixEventEvent.Decrypted, again);
};

/** Reads one message with its last edit. Throws when the server can't be reached. */
export const loadPersonal = (mx: MatrixClient, ref: EventRef): Promise<LoadedMessage> =>
  inTurn(async () => {
    let raw;
    try {
      raw = await mx.fetchRoomEvent(ref.room_id, ref.event_id);
    } catch (error) {
      const code = error instanceof MatrixError ? error.errcode : undefined;
      if (code === 'M_NOT_FOUND' || code === 'M_FORBIDDEN') return { state: 'gone' };
      throw error;
    }
    const event = new MatrixEvent({ ...raw, room_id: ref.room_id });
    if (event.isRedacted() || event.getSender() !== mx.getSafeUserId()) return { state: 'gone' };
    await mx.decryptEventIfNeeded(event);
    if (event.isDecryptionFailure()) {
      readAgainWithKeys(mx, ref, event);
      return { state: 'locked' };
    }
    const original = event.getOriginalContent();
    const loaded: LoadedMessage = {
      state: 'ready',
      message: { original, content: original, version: ref.event_id, ts: event.getTs() },
    };
    const bundled = raw.unsigned?.['m.relations']?.[RelationType.Replace];
    let edit: Edit | undefined;
    if (bundled && 'content' in (bundled as object)) {
      const replacement = new MatrixEvent({ ...(bundled as object), room_id: ref.room_id });
      if (replacement.getSender() === mx.getSafeUserId()) {
        await mx.decryptEventIfNeeded(replacement);
        // Showing the older text would invite writing over the newer one.
        if (replacement.isDecryptionFailure()) {
          readAgainWithKeys(mx, ref, replacement);
          return { state: 'locked' };
        }
        const content = newContent(replacement);
        const version = replacement.getId();
        if (content && version) edit = { version, ts: replacement.getTs(), content };
      }
    }
    return withEdit(ref, withEdit(ref, loaded, edit), editsOf(mx).get(ref.event_id));
  });

const record = (mx: MatrixClient, client: QueryClient, ref: EventRef, edit: Edit) => {
  const known = editsOf(mx).get(ref.event_id);
  // The same edit coming back brings the server's time, for a clock that is ahead.
  if (known && known.version !== edit.version && known.ts > edit.ts) return;
  editsOf(mx).set(ref.event_id, edit);
  client.setQueryData<LoadedMessage>(
    personalQueryKey(ref),
    (loaded) => loaded && withEdit(ref, loaded, edit)
  );
};

/** Follows changes made on other devices while the app runs. */
export const watchPersonal = (mx: MatrixClient, client: QueryClient): (() => void) => {
  clients.set(mx, client);
  const onTimeline = async (event: MatrixEvent, room: Room | undefined) => {
    if (!room || event.status !== null || room.roomId !== chooseNotesRoom(mx)) return;
    const relation = event.getRelation();
    const target = relation?.event_id;
    if (relation?.rel_type !== RelationType.Replace || !target) return;
    if (event.getSender() !== mx.getSafeUserId()) return;
    await mx.decryptEventIfNeeded(event);
    const ref = { room_id: room.roomId, event_id: target };
    if (event.isDecryptionFailure()) readAgainWithKeys(mx, ref, event);
    const content = newContent(event);
    const version = event.getId();
    if (!content || !version) return;
    record(mx, client, ref, {
      version,
      ts: event.getTs(),
      content,
    });
  };
  const onRedaction = (event: MatrixEvent, room: Room) => {
    const id = event.event.redacts ?? event.getContent().redacts;
    if (typeof id !== 'string') return;
    client.setQueryData<LoadedMessage>(
      personalQueryKey({ room_id: room.roomId, event_id: id }),
      (loaded) => loaded && { state: 'gone' }
    );
  };
  const onReset = (room: Room | undefined) => {
    if (room) client.invalidateQueries({ queryKey: [QUERY, room.roomId] });
  };
  mx.on(RoomEvent.Timeline, onTimeline);
  mx.on(RoomEvent.Redaction, onRedaction);
  mx.on(RoomEvent.TimelineReset, onReset);
  return () => {
    mx.off(RoomEvent.Timeline, onTimeline);
    mx.off(RoomEvent.Redaction, onRedaction);
    mx.off(RoomEvent.TimelineReset, onReset);
  };
};

let sent = 0;
export const newTxnId = (): string => {
  sent += 1;
  return `rimpo-day-${Date.now()}-${sent}`;
};

/** Sends a message, and leaves nothing half-sent in the conversation if that fails. */
const send = async (
  mx: MatrixClient,
  roomId: string,
  content: IContent,
  txnId = newTxnId()
): Promise<string> => {
  try {
    return (await mx.sendMessage(roomId, null, content as never, txnId)).event_id;
  } catch (error) {
    const failed = mx
      .getRoom(roomId)
      ?.getLiveTimeline()
      .getEvents()
      .find((event) => event.getTxnId() === txnId && event.status === EventStatus.NOT_SENT);
    if (failed) mx.cancelPendingEvent(failed);
    throw error;
  }
};

/** Writes a new message in the person's own room. */
export const createPersonal = async (
  mx: MatrixClient,
  client: QueryClient,
  roomId: string,
  content: IContent
): Promise<EventRef> => {
  const ref = { room_id: roomId, event_id: await send(mx, roomId, content) };
  client.setQueryData<LoadedMessage>(personalQueryKey(ref), {
    state: 'ready',
    message: { original: content, content, version: ref.event_id, ts: Date.now() },
  });
  return ref;
};

/** Changes a message. `edit` is the whole event, `content` what it now says. */
export const changePersonal = async (
  mx: MatrixClient,
  client: QueryClient,
  ref: EventRef,
  edit: IContent,
  content: IContent,
  txnId?: string
): Promise<string> => {
  const version = await send(mx, ref.room_id, edit, txnId);
  const known = editsOf(mx).get(ref.event_id);
  // Sync was faster than the answer, and has the server's time.
  if (known?.version === version) return version;
  const shown = client.getQueryData<LoadedMessage>(personalQueryKey(ref))?.message;
  // This device's clock may be behind; the server put this edit after the ones before it.
  const ts = Math.max(Date.now(), (known?.ts ?? 0) + 1, (shown?.ts ?? 0) + 1);
  record(mx, client, ref, { version, ts, content });
  return version;
};

/** How many of the last changes are looked at. */
const LAST_EDITS = 50;

/**
 * The change that `version`, sent from here on top of `base`, took the place of without anybody
 * here having seen it: another device's. The server has the order, so of two devices that write
 * at once the later one finds the other's. `tried` are this device's sends without an answer.
 */
export const editReplacedBy = async (
  mx: MatrixClient,
  client: QueryClient,
  ref: EventRef,
  version: string,
  base: string | undefined,
  tried: string[]
): Promise<{ id: string; content?: IContent } | undefined> => {
  const { chunk } = await mx.fetchRelations(ref.room_id, ref.event_id, RelationType.Replace, null, {
    limit: LAST_EDITS,
  });
  const edits = chunk.filter(
    ({ sender, unsigned }) => sender === mx.getSafeUserId() && !unsigned?.redacted_because
  );
  const index = edits.findIndex(({ event_id: id }) => id === version);
  if (index < 0) return undefined;
  // This device's clock may be ahead, and would hide what others write next.
  const ts = edits[index].origin_server_ts;
  const known = editsOf(mx).get(ref.event_id);
  if (known?.version === version) editsOf(mx).set(ref.event_id, { ...known, ts });
  client.setQueryData<LoadedMessage>(personalQueryKey(ref), (loaded) =>
    loaded?.message?.version === version
      ? { ...loaded, message: { ...loaded.message, ts } }
      : loaded
  );
  if (index > 0) client.invalidateQueries({ queryKey: personalQueryKey(ref) });

  const before = edits
    .slice(index + 1)
    .find(({ unsigned }) => !tried.includes(unsigned?.transaction_id ?? ''));
  if (!before || before.event_id === base) return undefined;
  const event = new MatrixEvent({ ...before, room_id: ref.room_id });
  await mx.decryptEventIfNeeded(event);
  return { id: before.event_id, content: newContent(event) };
};

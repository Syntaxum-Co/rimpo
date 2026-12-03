import { useEffect, useReducer } from 'react';
import {
  EventType,
  MatrixEvent,
  MatrixEventEvent,
  MsgType,
  RelationType,
  Room,
  RoomEvent,
} from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { PreviewInput, previewText } from '../data/preview';

/** The parts of a `MatrixEvent` a preview reads. */
export type PreviewEvent = Pick<
  MatrixEvent,
  'getType' | 'getContent' | 'getSender' | 'isDecryptionFailure' | 'isRedacted' | 'isRelation'
> & { sender?: { name?: string } | null };

const MSG_KINDS: Record<string, PreviewInput['kind']> = {
  [MsgType.Text]: 'text',
  [MsgType.Notice]: 'notice',
  [MsgType.Emote]: 'emote',
  [MsgType.Image]: 'image',
  [MsgType.Video]: 'video',
  [MsgType.Audio]: 'audio',
  [MsgType.File]: 'file',
};

const PREVIEW_TYPES: string[] = [
  EventType.RoomMessage,
  EventType.RoomMessageEncrypted,
  EventType.Sticker,
];

/** Whether an event is the kind a conversation row previews (a message, not an edit). */
export const isPreviewEvent = (event: PreviewEvent): boolean =>
  PREVIEW_TYPES.includes(event.getType()) &&
  !event.isRedacted() &&
  !event.isRelation(RelationType.Replace);

/** Adapts an SDK event to the input `previewText` takes. */
export const previewInputFor = (
  event: PreviewEvent,
  ownUserId: string,
  isDirect: boolean
): PreviewInput => {
  const senderId = event.getSender() ?? '';
  const base = { senderId, senderName: event.sender?.name ?? '', ownUserId, isDirect };
  if (event.isDecryptionFailure()) return { ...base, kind: 'undecryptable' };
  if (event.getType() === EventType.RoomMessageEncrypted) return { ...base, kind: 'encrypted' };
  const content = event.getContent();
  const body = typeof content.body === 'string' ? content.body : undefined;
  if (event.getType() === EventType.Sticker) return { ...base, kind: 'other', body };
  const kind = (typeof content.msgtype === 'string' && MSG_KINDS[content.msgtype]) || 'other';
  return { ...base, kind, body };
};

/** The newest previewable event of a room's live timeline. */
export const lastPreviewEvent = (room: Room): MatrixEvent | undefined => {
  const events = room.getLiveTimeline().getEvents();
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (isPreviewEvent(events[i])) return events[i];
  }
  return undefined;
};

export type RoomPreview = { text: string; timestamp?: number };

/**
 * The row preview of a room: the last message as "Sender: text", and its time (else the room's
 * last activity). Re-read on each render; `useRoomListRevision` re-renders the list.
 */
export const usePreview = (room: Room, isDirect: boolean): RoomPreview => {
  const mx = useMatrixClient();
  const event = lastPreviewEvent(room);
  if (!event) {
    const active = room.getLastActiveTimestamp();
    return { text: '', timestamp: active > 0 ? active : undefined };
  }
  return {
    text: previewText(previewInputFor(event, mx.getSafeUserId(), isDirect)),
    timestamp: event.getTs(),
  };
};

/**
 * A counter that changes whenever something a conversation row shows may have changed: new
 * timeline events, decryption, names, tags and receipts. One set of listeners for the list.
 */
export const useRoomListRevision = (): number => {
  const mx = useMatrixClient();
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const events = [
      RoomEvent.Timeline,
      RoomEvent.Redaction,
      RoomEvent.Name,
      RoomEvent.Tags,
      RoomEvent.Receipt,
      RoomEvent.LocalEchoUpdated,
    ] as const;
    events.forEach((name) => mx.on(name, bump));
    mx.on(MatrixEventEvent.Decrypted, bump);
    return () => {
      events.forEach((name) => mx.off(name, bump));
      mx.off(MatrixEventEvent.Decrypted, bump);
    };
  }, [mx]);
  return revision;
};

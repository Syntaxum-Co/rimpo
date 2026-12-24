import { useEffect, useReducer } from 'react';
import {
  EventType,
  MatrixEvent,
  MatrixEventEvent,
  MsgType,
  RelationType,
  Room,
  RoomEvent,
  RoomEventHandlerMap,
} from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { isPollStartType, POLL_START_TYPES } from '../../../../features/polls/pollContent';
import { messagePreviewText } from '../../../../utils/previewText';
import { isDayMessage } from '../../../../features/day/dayMessages';
import { voiceLength } from '../../../../features/voice-message/voiceContent';
import { PreviewInput, PreviewLabels, previewParts } from '../data/preview';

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
  ...POLL_START_TYPES,
];

/** Whether an event is the kind a conversation row previews (a message, not an edit). */
export const isPreviewEvent = (event: PreviewEvent): boolean =>
  PREVIEW_TYPES.includes(event.getType()) &&
  !event.isRedacted() &&
  !event.isRelation(RelationType.Replace);

/**
 * The same for the conversation with oneself: what My day shows from that room is not said there,
 * so neither is what can't be read, which may be a page.
 */
export const isOwnPreviewEvent = (event: PreviewEvent & Pick<MatrixEvent, 'getOriginalContent'>) =>
  isPreviewEvent(event) &&
  event.getType() !== EventType.RoomMessageEncrypted &&
  !event.isDecryptionFailure() &&
  !isDayMessage(event);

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
  if (isPollStartType(event.getType())) {
    return { ...base, kind: 'text', body: messagePreviewText(content) };
  }
  const body = typeof content.body === 'string' ? content.body : undefined;
  if (event.getType() === EventType.Sticker) return { ...base, kind: 'other', body };
  const kind = (typeof content.msgtype === 'string' && MSG_KINDS[content.msgtype]) || 'other';
  return { ...base, kind, body, voiceMs: voiceLength(content) };
};

/** The newest previewable event of a room's live timeline. */
export const lastPreviewEvent = (
  room: Room,
  previewable: (event: MatrixEvent) => boolean = isPreviewEvent
): MatrixEvent | undefined => {
  const events = room.getLiveTimeline().getEvents();
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (previewable(events[i])) return events[i];
  }
  return undefined;
};

export type RoomPreview = { sender?: string; text: string; timestamp?: number };

/**
 * The row preview of a room: the last message's sender and text, and its time (else the
 * room's last activity). The list computes it for the rows it renders, on each list revision.
 */
export const roomPreview = (
  room: Room,
  ownUserId: string,
  isDirect: boolean,
  labels?: PreviewLabels,
  event = lastPreviewEvent(room)
): RoomPreview => {
  if (!event) {
    const active = room.getLastActiveTimestamp();
    return { text: '', timestamp: active > 0 ? active : undefined };
  }
  return {
    ...previewParts(previewInputFor(event, ownUserId, isDirect), labels),
    timestamp: event.getTs(),
  };
};

/** Live timeline additions only: back-pagination and timeline resets do not change a row. */
export const isLiveTimelineEvent = (
  toStartOfTimeline: boolean | undefined,
  data: { liveEvent?: boolean } | undefined
): boolean => !toStartOfTimeline && !!data?.liveEvent;

/**
 * A counter that changes when something a conversation row shows may have changed: live
 * timeline events, decryption, redactions, local echoes, names and tags. Unread counts reach
 * the list through `roomToUnreadAtom`. Bursts (sync catch-up, key-backup restore) are
 * coalesced into one change per animation frame, with one set of listeners for the list.
 */
export const useRoomListRevision = (): number => {
  const mx = useMatrixClient();
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let frame: number | undefined;
    const schedule = () => {
      if (frame !== undefined) return;
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        bump();
      });
    };
    const onTimeline: RoomEventHandlerMap[RoomEvent.Timeline] = (
      event,
      room,
      toStartOfTimeline,
      removed,
      data
    ) => {
      if (isLiveTimelineEvent(toStartOfTimeline, data)) schedule();
    };
    const events = [
      RoomEvent.Redaction,
      RoomEvent.Name,
      RoomEvent.Tags,
      RoomEvent.LocalEchoUpdated,
    ] as const;
    mx.on(RoomEvent.Timeline, onTimeline);
    events.forEach((name) => mx.on(name, schedule));
    mx.on(MatrixEventEvent.Decrypted, schedule);
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      mx.off(RoomEvent.Timeline, onTimeline);
      events.forEach((name) => mx.off(name, schedule));
      mx.off(MatrixEventEvent.Decrypted, schedule);
    };
  }, [mx]);
  return revision;
};

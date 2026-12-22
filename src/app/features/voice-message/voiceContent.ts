import { IContent, IEventRelation, MsgType, RelationType } from 'matrix-js-sdk';
import type { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import type { IReplyDraft } from '../../state/room/roomInputDrafts';
import { getMentionContent } from '../../utils/room';
import { formatLength } from './waveform';

/** Marks an `m.audio` message as a voice message (MSC3245, the unstable name clients use). */
export const VOICE_KEY = 'org.matrix.msc3245.voice';
const VOICE_KEY_STABLE = 'm.voice';
/** Length in milliseconds and waveform (MSC1767 and MSC3246). */
export const AUDIO_DETAILS_KEY = 'org.matrix.msc1767.audio';
const TEXT_KEY = 'org.matrix.msc1767.text';

/** The text other clients show when they cannot play audio. Not translated: it is sent. */
const FALLBACK_BODY = 'Voice message';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isVoiceMessage = (content: Record<string, unknown>): boolean =>
  content.msgtype === MsgType.Audio &&
  (isObject(content[VOICE_KEY]) || isObject(content[VOICE_KEY_STABLE]));

const positive = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

const MAX_READ_SAMPLES = 2048;

export type VoiceDetails = { durationMs?: number; waveform?: number[] };

/** Length and waveform as sent by any client; what is missing or malformed is left out. */
export const voiceDetails = (content: Record<string, unknown>): VoiceDetails => {
  const audio = isObject(content[AUDIO_DETAILS_KEY]) ? content[AUDIO_DETAILS_KEY] : undefined;
  const info = isObject(content.info) ? content.info : undefined;
  const waveform = Array.isArray(audio?.waveform)
    ? audio.waveform.slice(0, MAX_READ_SAMPLES).map((value: unknown) => positive(value) ?? 0)
    : [];
  return {
    durationMs: positive(audio?.duration) ?? positive(info?.duration),
    waveform: waveform.some((value) => value > 0) ? waveform : undefined,
  };
};

/** A voice message's length, 0 when its sender gave none; undefined for other messages. */
export const voiceLength = (content: Record<string, unknown>): number | undefined =>
  isVoiceMessage(content) ? voiceDetails(content).durationMs ?? 0 : undefined;

/** One line for room lists, reply quotes and notifications: "Voice message (0:12)". */
export const voicePreview = (lengthMs: number, label: string): string =>
  lengthMs > 0 ? `${label} (${formatLength(lengthMs)})` : label;

export type UploadedVoice = {
  mxc: string;
  mimetype: string;
  size: number;
  durationMs: number;
  waveform?: number[];
  encInfo?: EncryptedAttachmentInfo;
};

export const voiceMessageContent = (voice: UploadedVoice): IContent => {
  const duration = Math.round(voice.durationMs);
  const content: IContent = {
    msgtype: MsgType.Audio,
    body: FALLBACK_BODY,
    info: { mimetype: voice.mimetype, size: voice.size, duration },
    [TEXT_KEY]: FALLBACK_BODY,
    [AUDIO_DETAILS_KEY]: { duration, ...(voice.waveform && { waveform: voice.waveform }) },
    [VOICE_KEY]: {},
  };
  if (voice.encInfo) content.file = { ...voice.encInfo, url: voice.mxc };
  else content.url = voice.mxc;
  return content;
};

/** Where a voice message goes: the reply and the thread the composer is set to. */
export type VoiceTarget = {
  ownUserId: string;
  replyDraft?: IReplyDraft;
  threadRootId?: string;
  /** The composer's thread relation, made when the message is sent (it names the last reply). */
  threadRelation?: IEventRelation;
  /** The thread composer's "Also send to the room". */
  alsoSendToRoom?: boolean;
};

const relationOf = ({ replyDraft, threadRelation }: VoiceTarget): IEventRelation | undefined => {
  if (threadRelation) return threadRelation;
  if (!replyDraft) return undefined;
  const relation: IEventRelation = { 'm.in_reply_to': { event_id: replyDraft.eventId } };
  if (replyDraft.relation?.rel_type === RelationType.Thread) {
    relation.rel_type = RelationType.Thread;
    relation.event_id = replyDraft.relation.event_id;
    relation.is_falling_back = false;
  }
  return relation;
};

/** The events to send for one voice message, related as a text message would be. */
export const voiceEvents = (content: IContent, target: VoiceTarget): IContent[] => {
  const { replyDraft, threadRootId, alsoSendToRoom, ownUserId } = target;
  const mentioned = replyDraft && replyDraft.userId !== ownUserId ? [replyDraft.userId] : [];
  const base: IContent = { ...content, 'm.mentions': getMentionContent(mentioned, false) };
  const relation = relationOf(target);
  const events = [relation ? { ...base, 'm.relates_to': relation } : base];
  if (threadRootId && alsoSendToRoom) {
    events.push({ ...base, 'm.relates_to': { 'm.in_reply_to': { event_id: threadRootId } } });
  }
  return events;
};

import { voicePreview } from '../../../../features/voice-message/voiceContent';

export type PreviewInput = {
  kind:
    | 'text'
    | 'notice'
    | 'emote'
    | 'image'
    | 'video'
    | 'audio'
    | 'file'
    | 'encrypted'
    | 'undecryptable'
    | 'other';
  body?: string;
  /** Set for a voice message: its length in milliseconds, or 0 when the sender gave none. */
  voiceMs?: number;
  senderId: string;
  senderName: string;
  ownUserId: string;
  isDirect: boolean;
};

const MAX_BODY = 140;

/** The words a preview uses, so the screen can pass translations. English by default. */
export type PreviewLabels = {
  encrypted: string;
  you: string;
  image: string;
  video: string;
  audio: string;
  voice: string;
  file: string;
};

export const ENGLISH_PREVIEW_LABELS: PreviewLabels = {
  encrypted: 'Encrypted message',
  you: 'You',
  image: 'Photo',
  video: 'Video',
  audio: 'Audio',
  voice: 'Voice message',
  file: 'File',
};

const MEDIA_KINDS = ['image', 'video', 'audio', 'file'] as const;
type MediaKind = typeof MEDIA_KINDS[number];
const isMedia = (kind: PreviewInput['kind']): kind is MediaKind =>
  (MEDIA_KINDS as readonly string[]).includes(kind);

const clean = (body: string): string => {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > MAX_BODY ? `${flat.slice(0, MAX_BODY)}…` : flat;
};

const firstName = (name: string, senderId: string): string => {
  const trimmed = name.trim();
  if (trimmed) return trimmed.split(/\s/)[0];
  const match = /^@([^:]+)/.exec(senderId);
  return match ? match[1] : senderId;
};

/** A preview as the row shows it: the sender (shown in bold) apart from the text. */
export type PreviewParts = { sender?: string; text: string };

export const previewParts = (
  input: PreviewInput,
  labels: PreviewLabels = ENGLISH_PREVIEW_LABELS
): PreviewParts => {
  if (input.kind === 'encrypted' || input.kind === 'undecryptable') {
    return { text: labels.encrypted };
  }

  const own = input.senderId === input.ownUserId;
  const who = own ? labels.you : firstName(input.senderName, input.senderId);
  let content = isMedia(input.kind) ? labels[input.kind] : clean(input.body ?? '');
  if (input.voiceMs !== undefined) content = voicePreview(input.voiceMs, labels.voice);
  if (!content) return { text: '' };

  if (input.kind === 'emote') return { text: `${who} ${content}` };
  if (input.isDirect && !own) return { text: content };
  return { sender: who, text: content };
};

export const previewText = (
  input: PreviewInput,
  labels: PreviewLabels = ENGLISH_PREVIEW_LABELS
): string => {
  const { sender, text } = previewParts(input, labels);
  return sender ? `${sender}: ${text}` : text;
};

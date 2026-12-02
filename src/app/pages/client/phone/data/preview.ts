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
  senderId: string;
  senderName: string;
  ownUserId: string;
  isDirect: boolean;
};

const MAX_BODY = 140;

const MEDIA_LABEL: Partial<Record<PreviewInput['kind'], string>> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Audio',
  file: 'File',
};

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

export const previewText = (input: PreviewInput): string => {
  if (input.kind === 'encrypted' || input.kind === 'undecryptable') return 'Encrypted message';

  const own = input.senderId === input.ownUserId;
  const who = own ? 'You' : firstName(input.senderName, input.senderId);
  const media = MEDIA_LABEL[input.kind];
  const content = media ?? clean(input.body ?? '');
  if (!content) return '';

  if (input.kind === 'emote') return `${who} ${content}`;
  if (input.isDirect && !own && !media) return content;
  return `${who}: ${content}`;
};

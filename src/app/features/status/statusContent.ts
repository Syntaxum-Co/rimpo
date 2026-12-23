/** Account data that holds the status a person set, and which ones rimpo sets by itself. */
export const STATUS_EVENT = 'com.rimpo.status';
export const MAX_STATUS = 100;

// Red, so that it is seen on dark and light alike.
export const CALL_EMOJI = '☎️';
export const EVENT_EMOJI = '📅';
/** What a status without an emoji of its own is shown with. */
const PLAIN_EMOJI = '💬';

export type OwnStatus = {
  /** An emoji and words, as others read it. */
  text?: string;
  /** When it goes away by itself, in milliseconds. */
  until?: number;
  /** Say it while in a call. */
  call: boolean;
  /** Say it during an event of the person's calendar. */
  event: boolean;
};

const LEADING_EMOJI =
  /^(?:\p{RI}\p{RI}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/u;

/** One line of a sensible length: what others write is not trusted to be so. */
export const cleanStatus = (text: unknown): string => {
  if (typeof text !== 'string') return '';
  const line = text.replace(/\s+/g, ' ').trim();
  return Array.from(line).slice(0, MAX_STATUS).join('').trim();
};

export const splitStatus = (status: string): { emoji: string; words: string } => {
  const emoji = LEADING_EMOJI.exec(status)?.[0];
  return emoji
    ? { emoji, words: status.slice(emoji.length).trim() }
    : { emoji: PLAIN_EMOJI, words: status };
};

/** Set by rimpo while something lasts, so it says nothing of someone who is away. */
const isPassing = (status: string): boolean => {
  const { emoji } = splitStatus(status);
  return emoji === CALL_EMOJI || emoji === EVENT_EMOJI;
};

/** The status of a person's presence, unless it is out of date or empty. */
export const shownStatus = (content: unknown): string | undefined => {
  const { status_msg: message, presence } = (content ?? {}) as Record<string, unknown>;
  const status = cleanStatus(message);
  // A closed app can't take back what it said of a call.
  if (!status || (presence === 'offline' && isPassing(status))) return undefined;
  return status;
};

export const readOwnStatus = (content: unknown): OwnStatus => {
  const { version, text, until, call, event } = (content ?? {}) as Record<string, unknown>;
  if (version !== 1) return { call: true, event: true };
  return {
    text: cleanStatus(text) || undefined,
    until: typeof until === 'number' && Number.isFinite(until) ? until : undefined,
    call: call !== false,
    event: event !== false,
  };
};

export const ownStatusContent = ({ text, until, call, event }: OwnStatus) => ({
  version: 1,
  ...(text ? { text } : {}),
  ...(text && until ? { until } : {}),
  call,
  event,
});

/** The status the person set, while it lasts. */
export const setStatus = ({ text, until }: OwnStatus, now: number): string | undefined =>
  text && (until === undefined || until > now) ? text : undefined;

type Doing = { inCall: boolean; inEvent: boolean; now: number };
type Words = { call: string; event: string };

/**
 * What others should read. A call comes first, because it is what the person is doing; an
 * event of a calendar doesn't replace what they said themselves, such as a vacation.
 */
export const wantedStatus = (
  own: OwnStatus,
  { inCall, inEvent, now }: Doing,
  words: Words
): string | undefined => {
  if (own.call && inCall) return `${CALL_EMOJI} ${words.call}`;
  const text = setStatus(own, now);
  if (text) return text;
  return own.event && inEvent ? `${EVENT_EMOJI} ${words.event}` : undefined;
};

/**
 * Whether a device that just started takes away the status it finds. One that another Matrix
 * app set stays.
 */
export const isLeftOver = (current: string | undefined, own: OwnStatus): boolean =>
  !!current && (isPassing(current) || current === own.text);

/** How long a call membership counts when it doesn't say. */
const MEMBERSHIP_MS = 4 * 60 * 60 * 1000;

/** Whether a call membership of the person, on any of their devices, is still valid. */
export const isLiveMembership = (content: unknown, sentAt: number, now: number): boolean => {
  const membership = (content ?? {}) as Record<string, unknown>;
  if (typeof membership.application !== 'string') return false;
  const { created_ts: created, expires } = membership;
  const from = typeof created === 'number' ? created : sentAt;
  return from + (typeof expires === 'number' ? expires : MEMBERSHIP_MS) > now;
};

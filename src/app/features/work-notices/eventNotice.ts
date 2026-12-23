/*
 * An event from an outside service that the Agent Gateway posted (gateway/WEBHOOKS.md), read
 * from its versioned key. The Gateway already checked and cleaned it, so anything that is not
 * exactly in the contract is shown as the message's text, which says the same. Call this only
 * for an account the room trusts (`workSources.ts`).
 */

export const EVENT_KEY = 'com.rimpo.event';

const STATUSES = ['done', 'attention', 'failed', 'waiting'] as const;
export type EventStatus = typeof STATUSES[number];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  done: 'WorkNotices.event.done',
  attention: 'WorkNotices.event.attention',
  failed: 'WorkNotices.event.failed',
  waiting: 'WorkNotices.event.waiting',
};

export type EventNotice = {
  /** The name an administrator gave the webhook. */
  source: string;
  title: string;
  status?: EventStatus;
  facts: { label: string; value: string }[];
  link?: string;
  /** When it happened, in milliseconds. */
  time?: number;
};

type Data = Record<string, unknown>;

const KEYS = ['version', 'source', 'title', 'status', 'facts', 'link', 'time'];
const MAX_FACTS = 8;
const MAX_LINK = 2048;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

// Line breaks, control characters, and the marks that reverse the text around them.
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/u;

const isObject = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.length <= max * 2 &&
  Array.from(value).length <= max &&
  !UNSAFE.test(value);

const isStatus = (value: unknown): value is EventStatus => STATUSES.includes(value as EventStatus);

const isLink = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.length > MAX_LINK || !value.startsWith('https://')) {
    return false;
  }
  try {
    const url = new URL(value);
    // Written as it will be opened, so that the host shown is the real one.
    return url.href === value && !url.username && !url.password;
  } catch {
    return false;
  }
};

const isFact = (value: unknown): value is EventNotice['facts'][number] =>
  isObject(value) &&
  Object.keys(value).length === 2 &&
  isText(value.label, 40) &&
  isText(value.value, 200);

/** The event in a message's content, or undefined when it has none, or not a valid one. */
export const readEventNotice = (content: Data | undefined): EventNotice | undefined => {
  const data = content?.[EVENT_KEY];
  if (!isObject(data) || data.version !== 1) return undefined;
  if (!Object.keys(data).every((key) => KEYS.includes(key))) return undefined;
  const { source, title, status, facts = [], link, time } = data;
  if (!isText(source, 60) || !isText(title, 200)) return undefined;
  if (status !== undefined && !isStatus(status)) return undefined;
  if (!Array.isArray(facts) || facts.length > MAX_FACTS || !facts.every(isFact)) return undefined;
  if (link !== undefined && !isLink(link)) return undefined;
  if (time === undefined) return { source, title, status, facts, link };
  const at = typeof time === 'string' && TIME.test(time) ? Date.parse(time) : NaN;
  return Number.isNaN(at) ? undefined : { source, title, status, facts, link, time: at };
};

/**
 * One line for an event, with its status in the reader's language. Unlike the card, a quote
 * shows for any account, so the line only says what the message's own text says.
 */
export const eventPreview = (
  content: Data,
  translate: (key: string) => string
): string | undefined => {
  const notice = readEventNotice(content);
  if (!notice || typeof content.body !== 'string') return undefined;
  const { source, title, status } = notice;
  const [line] = content.body.split('\n');
  if (!line.startsWith(`${source} · `) || !line.endsWith(` · ${title}`)) return undefined;
  return [source, status && translate(EVENT_STATUS_LABELS[status]), title]
    .filter(Boolean)
    .join(' · ');
};

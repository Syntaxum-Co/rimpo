import type { IContent, MatrixEvent } from 'matrix-js-sdk';
import { getMatrixToUser } from '../../plugins/matrix-to';
import { isUserId } from '../../utils/matrix';
import { sanitizeText } from '../../utils/sanitize';

/*
 * The contract is docs/tasks.md. A task is an ordinary message with `TASK_KEY`; what happens to
 * it later is an ordinary message with `TASK_CHANGE_KEY` that references the first one. Anyone
 * in the room can write either, so everything here is read as untrusted.
 */
export const TASK_KEY = 'com.rimpo.task';
export const TASK_CHANGE_KEY = 'com.rimpo.task.change';
const VERSION = 1;
export const MAX_TASK_TITLE = 200;
const MAX_ID_LENGTH = 255;

/** A day in the calendar, `2026-12-24`, the same for everyone whatever their time zone. */
export type CalendarDate = string;

export type Task = {
  title: string;
  owner: string;
  due?: CalendarDate;
  /** The message it was made from. */
  source?: string;
};

export type TaskChange = {
  done?: boolean;
  owner?: string;
  /** `null` takes the date away. */
  due?: CalendarDate | null;
};

type Data = Record<string, unknown>;

const isObject = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isEventId = (value: unknown): value is string =>
  typeof value === 'string' && /^\$\S+$/.test(value) && value.length <= MAX_ID_LENGTH;

const isOwner = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_ID_LENGTH && isUserId(value);

export const isCalendarDate = (value: unknown): value is CalendarDate => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // JavaScript turns 30 February into 2 March; that is not the day that was written.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

// Control characters, and the marks that reverse the direction of the text around them.
const UNSAFE = /[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]+/gu;

/** One line of plain text, at most as long as a title may be. */
export const cleanTitle = (value: string): string => {
  const clean = value
    .slice(0, MAX_TASK_TITLE * 4)
    .replace(UNSAFE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = Array.from(clean);
  return letters.length > MAX_TASK_TITLE
    ? `${letters.slice(0, MAX_TASK_TITLE - 1).join('')}…`
    : clean;
};

export const readTask = (content: unknown): Task | undefined => {
  const data = isObject(content) ? content[TASK_KEY] : undefined;
  if (!isObject(data) || data.version !== VERSION) return undefined;
  const title = typeof data.title === 'string' ? cleanTitle(data.title) : '';
  if (!title || !isOwner(data.owner)) return undefined;
  if (data.due !== undefined && !isCalendarDate(data.due)) return undefined;
  if (data.source !== undefined && !isEventId(data.source)) return undefined;
  return { title, owner: data.owner, due: data.due, source: data.source };
};

/** A change is taken whole or not at all. */
export const readTaskChange = (content: unknown): TaskChange | undefined => {
  const data = isObject(content) ? content[TASK_CHANGE_KEY] : undefined;
  if (!isObject(data) || data.version !== VERSION) return undefined;
  const { done, owner, due } = data;
  if (done === undefined && owner === undefined && due === undefined) return undefined;
  if (done !== undefined && typeof done !== 'boolean') return undefined;
  if (owner !== undefined && !isOwner(owner)) return undefined;
  if (due !== undefined && due !== null && !isCalendarDate(due)) return undefined;
  return {
    ...(done !== undefined && { done }),
    ...(owner !== undefined && { owner }),
    ...(due !== undefined && { due }),
  };
};

/**
 * What a live, decrypted message says, as it was first sent: a later edit is text for other
 * apps and changes nothing here.
 */
const messageContent = (event: MatrixEvent): IContent | undefined =>
  event.getType() === 'm.room.message' &&
  !event.isState() &&
  !event.isRedacted() &&
  event.getRelation()?.rel_type !== 'm.replace'
    ? event.getOriginalContent()
    : undefined;

export const taskOf = (event: MatrixEvent): Task | undefined => readTask(messageContent(event));

export const taskChangeOf = (
  event: MatrixEvent
): { taskId: string; change: TaskChange } | undefined => {
  const relation = event.getRelation();
  if (relation?.rel_type !== 'm.reference' || !isEventId(relation.event_id)) return undefined;
  const change = readTaskChange(messageContent(event));
  return change && { taskId: relation.event_id, change };
};

/* Writing */

/** The words of a message, in the language of whoever sends it. */
export type TaskWords = {
  /** What it says, one fact on each line. */
  lines: string[];
  /** The owner's name, as it is in `lines`; other apps show it as a mention. */
  ownerName?: string;
};

const textContent = ({ lines, ownerName }: TaskWords, owner?: string): IContent => {
  const body = lines.join('\n');
  if (!owner || !ownerName) return { body };
  const name = sanitizeText(ownerName);
  const link = `<a href="${getMatrixToUser(sanitizeText(owner))}">${name}</a>`;
  const html = lines.map((line) => {
    // The name ends its own line, so a title that holds the same name stays as it is.
    const safe = sanitizeText(line);
    return line !== lines[0] && safe.endsWith(name)
      ? `${safe.slice(0, safe.length - name.length)}${link}`
      : safe;
  });
  return { body, format: 'org.matrix.custom.html', formatted_body: html.join('<br>') };
};

/** Tells the owner, unless they did it themselves. Without anyone, says so: names stay names. */
const mentions = (owner: string | undefined, sender: string): IContent => ({
  'm.mentions': owner && owner !== sender ? { user_ids: [owner] } : {},
});

/** The message that makes a task. `thread` is the root of the thread it belongs to. */
export const buildTask = (
  task: Task,
  words: TaskWords,
  sender: string,
  thread?: string
): IContent => {
  const { title, owner, due, source } = task;
  const reply = source ? { 'm.in_reply_to': { event_id: source } } : undefined;
  const threaded = thread && {
    rel_type: 'm.thread',
    event_id: thread,
    is_falling_back: !source,
    'm.in_reply_to': { event_id: source ?? thread },
  };
  const relation = threaded || reply;
  return {
    msgtype: 'm.text',
    ...textContent(words, owner),
    ...mentions(owner, sender),
    ...(relation && { 'm.relates_to': relation }),
    [TASK_KEY]: {
      version: VERSION,
      title: cleanTitle(title),
      owner,
      ...(due && { due }),
      ...(source && { source }),
    },
  };
};

/**
 * The message that changes a task. A notice, which notifies nobody, unless it hands the task to
 * someone else: push rules drop mentions in notices.
 */
export const buildTaskChange = (
  taskId: string,
  change: TaskChange,
  words: TaskWords,
  sender: string
): IContent => ({
  msgtype: change.owner && change.owner !== sender ? 'm.text' : 'm.notice',
  ...textContent(words, change.owner),
  ...mentions(change.owner, sender),
  'm.relates_to': { rel_type: 'm.reference', event_id: taskId },
  [TASK_CHANGE_KEY]: { version: VERSION, ...change },
});

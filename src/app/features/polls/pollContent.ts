import type { MatrixEvent } from 'matrix-js-sdk';
import { M_POLL_END, M_POLL_RESPONSE, M_POLL_START } from 'matrix-js-sdk/lib/@types/polls';
import { PollEndEvent } from 'matrix-js-sdk/lib/extensible_events_v1/PollEndEvent';
import { PollResponseEvent } from 'matrix-js-sdk/lib/extensible_events_v1/PollResponseEvent';
import { PollStartEvent } from 'matrix-js-sdk/lib/extensible_events_v1/PollStartEvent';

/*
 * Polls (MSC3381). Two forms are in use, and both are read here:
 *
 * - `org.matrix.msc3381.poll.*`, the form Element and other clients send today, and rimpo too.
 * - `m.poll.*` as merged into the specification, whose content keys are different (`m.poll`,
 *   `m.id`, `m.selections`). The SDK's classes only know that form's event types, not its content.
 */

type Json = Record<string, unknown>;

/** Matches both names. The room timeline and lists key their rows by event type. */
export const POLL_START_TYPES: string[] = [M_POLL_START.name, M_POLL_START.altName];
export const POLL_RESPONSE_TYPES: string[] = [M_POLL_RESPONSE.name, M_POLL_RESPONSE.altName];
export const POLL_END_TYPES: string[] = [M_POLL_END.name, M_POLL_END.altName];

export const isPollStartType = (type: string): boolean => POLL_START_TYPES.includes(type);

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 20;
/** With every option at its limit, the event still fits in 64 KiB once encrypted. */
export const MAX_QUESTION = 340;
export const MAX_OPTION = 200;

export type PollOption = { id: string; text: string };

export type Poll = {
  question: string;
  options: PollOption[];
  maxSelections: number;
  /** Results stay hidden until the poll ends. */
  hidden: boolean;
  /** Sent in the form merged into the specification, so it is answered in that form. */
  stable: boolean;
};

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonBlank = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** The plain text of an extensible event or of a part of one (MSC1767, old and new forms). */
const readText = (content: unknown): string | undefined => {
  if (!isObject(content)) return undefined;
  const lists = [content['m.text'], content['org.matrix.msc1767.message'], content['m.message']];
  const plain = lists
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .filter(isObject)
    .find(({ mimetype }) => mimetype === undefined || mimetype === 'text/plain');
  return (
    nonBlank(content['org.matrix.msc1767.text']) ??
    nonBlank(content['m.text']) ??
    nonBlank(plain?.body) ??
    nonBlank(content.body)
  );
};

const readBlock = (content: Json): Json | undefined =>
  [content[M_POLL_START.name], content['m.poll'], content[M_POLL_START.altName]].find(isObject);

/**
 * The poll a start event describes, or undefined when it breaks the rules: no question, no
 * options or more than 20, an option without text or ID, a repeated ID, or a limit that is not a
 * positive whole number. Such an event shows as its text.
 */
export const readPoll = (content: Json): Poll | undefined => {
  const block = readBlock(content);
  const question = readText(block?.question);
  if (!block || !question || !Array.isArray(block.answers)) return undefined;
  const { answers, kind, max_selections: limit = 1 } = block;
  if (answers.length === 0 || answers.length > MAX_OPTIONS) return undefined;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) return undefined;

  const options: PollOption[] = [];
  answers.forEach((answer: unknown) => {
    const text = readText(answer);
    const id = isObject(answer) ? nonBlank(answer.id) && answer.id : undefined;
    const stableId = isObject(answer) ? nonBlank(answer['m.id']) && answer['m.id'] : undefined;
    const known = id ?? stableId;
    if (text && typeof known === 'string') options.push({ id: known, text });
  });
  if (options.length !== answers.length) return undefined;
  if (new Set(options.map(({ id }) => id)).size !== options.length) return undefined;

  return {
    question,
    options,
    maxSelections: Math.min(limit, options.length),
    // Kinds this client does not know count as undisclosed, as the specification asks.
    hidden: !['org.matrix.msc3381.poll.disclosed', 'm.disclosed', 'm.poll.disclosed'].includes(
      kind as string
    ),
    stable: isObject(content['m.poll']) && !isObject(content[M_POLL_START.name]),
  };
};

/** What a start or end event says to clients that don't draw polls. */
export const pollText = (content: Json): string | undefined =>
  readText(content) ?? readText(readBlock(content)?.question);

/** Whether this content is a poll's start or end, whatever type the event has. */
export const isPollContent = (content: Json): boolean =>
  !!readBlock(content) || POLL_END_TYPES.some((type) => isObject(content[type]));

/** One line for lists, quotes and notifications: "Poll: Where do we meet?". */
export const pollPreview = (content: Json, label: string): string | undefined => {
  if (!isPollContent(content)) return undefined;
  const poll = readPoll(content);
  if (poll) return `${label}: ${poll.question}`;
  return pollText(content) ?? label;
};

/** The options a response picks. An empty list withdraws the vote; so does an invalid one. */
export const readVote = (content: Json, poll: Poll): string[] => {
  const block = [content[M_POLL_RESPONSE.name], content[M_POLL_RESPONSE.altName]].find(isObject);
  const answers = block?.answers ?? content['m.selections'];
  if (!Array.isArray(answers)) return [];
  const picked = answers.slice(0, poll.maxSelections);
  const known = new Set(poll.options.map(({ id }) => id));
  return picked.every((id) => known.has(id)) ? Array.from(new Set(picked)) : [];
};

type OutgoingEvent = { type: string; content: Json };

export type PollDraft = {
  question: string;
  options: string[];
  multiple: boolean;
  hidden: boolean;
};

export const buildPollStart = (draft: PollDraft): OutgoingEvent =>
  PollStartEvent.from(
    draft.question,
    draft.options,
    draft.hidden ? 'org.matrix.msc3381.poll.undisclosed' : 'org.matrix.msc3381.poll.disclosed',
    draft.multiple ? draft.options.length : 1
  ).serialize() as OutgoingEvent;

const reference = (pollId: string) => ({
  'm.relates_to': { rel_type: 'm.reference', event_id: pollId },
});

export const buildVote = (poll: Poll, pollId: string, optionIds: string[]): OutgoingEvent => {
  if (poll.stable) {
    return {
      type: M_POLL_RESPONSE.altName,
      content: { ...reference(pollId), 'm.selections': optionIds },
    };
  }
  if (optionIds.length > 0) {
    return PollResponseEvent.from(optionIds, pollId).serialize() as OutgoingEvent;
  }
  // The SDK drops an empty list, which is how a vote is withdrawn.
  return {
    type: M_POLL_RESPONSE.name,
    content: { ...reference(pollId), [M_POLL_RESPONSE.name]: { answers: [] } },
  };
};

export const buildPollEnd = (poll: Poll, pollId: string, text: string): OutgoingEvent =>
  poll.stable
    ? {
        type: M_POLL_END.altName,
        content: { ...reference(pollId), 'm.text': [{ body: text }] },
      }
    : (PollEndEvent.from(pollId, text).serialize() as OutgoingEvent);

/** The poll an event answers or ends. The relation is readable even before decryption. */
export const getPollReference = (mEvent: MatrixEvent): string | undefined => {
  const relation = mEvent.getRelation();
  return relation?.rel_type === 'm.reference' ? relation.event_id : undefined;
};

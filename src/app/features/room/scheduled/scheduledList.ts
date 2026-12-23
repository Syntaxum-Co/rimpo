import type { IContent } from 'matrix-js-sdk';
import { deepCompare } from 'matrix-js-sdk/lib/utils';

/** The unstable feature of MSC4140, delayed events. */
export const DELAYED_EVENTS = 'org.matrix.msc4140';
/** Below this no time that a person would pick fits. */
const SHORTEST_USEFUL_LIMIT_MS = 5 * 60_000;

/**
 * Whether the server schedules messages. `unknown` is a check that failed, never a "no": the
 * two are told apart everywhere.
 */
export type SchedulingSupport =
  | { state: 'checking' | 'off' | 'unknown' }
  /** It does, but holds them for too short a time to be of use. */
  | { state: 'too_short'; maxDelay: number }
  /** `maxDelay` is the longest wait it accepts, when it says. */
  | { state: 'on'; maxDelay?: number };

/** A text message that the server holds and sends at `sendAt`. */
export type ScheduledMessage = {
  delayId: string;
  roomId: string;
  sendAt: number;
  content: IContent;
};

/**
 * Text that is no longer scheduled and was not sent, kept so that it isn't lost: a change whose
 * second step failed, or a room that became encrypted.
 */
export type StoppedMessage = {
  id: string;
  roomId: string;
  content: IContent;
  reason: 'change' | 'encrypted';
  /** The scheduled message it was meant to replace. */
  replaces: string;
  /**
   * What became of that one: `cancelled` for sure, or just `absent` from the server's list. Until
   * one is known it may still be waiting there, and nothing is said about this text.
   */
  settled?: 'cancelled' | 'absent';
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the server's own words: `/versions`, and `/capabilities` when it answered. */
export const readSupport = (versions: unknown, capabilities?: unknown): SchedulingSupport => {
  if (!isObject(versions) || !Array.isArray(versions.versions)) return { state: 'unknown' };
  const features = versions.unstable_features;
  if (!isObject(features) || features[DELAYED_EVENTS] !== true) return { state: 'off' };
  const limits = isObject(capabilities) ? capabilities[`${DELAYED_EVENTS}.delayed_events`] : {};
  const maxDelay = isObject(limits) ? limits.max_delay_ms : undefined;
  if (typeof maxDelay !== 'number') return { state: 'on' };
  return maxDelay < SHORTEST_USEFUL_LIMIT_MS
    ? { state: 'too_short', maxDelay }
    : { state: 'on', maxDelay };
};

/** Text only: calls also use delayed events, and those are not the person's messages. */
const parseItem = (value: unknown): ScheduledMessage | undefined => {
  if (!isObject(value) || value.type !== 'm.room.message' || 'state_key' in value) return undefined;
  const { delay_id: delayId, room_id: roomId, content } = value;
  // The second name of each pair is the one from earlier revisions of MSC4140.
  const delay = value.delay_ms ?? value.delay;
  const since = value.delayed_since_ts ?? value.running_since;
  if (typeof delayId !== 'string' || typeof roomId !== 'string') return undefined;
  if (typeof delay !== 'number' || typeof since !== 'number') return undefined;
  if (!isObject(content) || typeof content.body !== 'string') return undefined;
  return { delayId, roomId, sendAt: since + delay, content };
};

/** The answer of `GET delayed_events`, soonest first. Its shape changed between revisions. */
export const parseScheduled = (response: unknown): ScheduledMessage[] => {
  if (!isObject(response)) return [];
  const items = response.delayed_events ?? response.scheduled;
  if (!Array.isArray(items)) return [];
  return items
    .map(parseItem)
    .filter((item): item is ScheduledMessage => !!item)
    .sort((a, b) => a.sendAt - b.sendAt);
};

/** Whether a message goes to a thread: to this one when `rootId` is given. */
export const isForThread = ({ content }: { content: IContent }, rootId?: string): boolean => {
  const relation = content['m.relates_to'];
  return relation?.rel_type === 'm.thread' && (!rootId || relation.event_id === rootId);
};

export const isSameMessage = (
  a: { roomId: string; content: IContent },
  b: { roomId: string; content: IContent }
): boolean => a.roomId === b.roomId && deepCompare(a.content, b.content);

/**
 * Settles the stopped texts with the server's list. Those it shows to be scheduled after all are
 * dropped: an answer that got lost doesn't mean that the request did, and putting such a text
 * back would send it twice. `busy` are still being replaced, so the list can't tell yet.
 */
export const reconcileStopped = (
  stopped: StoppedMessage[],
  scheduled: ScheduledMessage[],
  busy: ReadonlySet<string> = new Set()
): StoppedMessage[] => {
  const next = stopped.flatMap((text) => {
    if (busy.has(text.id)) return [text];
    if (scheduled.some((item) => item.delayId === text.replaces || isSameMessage(item, text))) {
      return [];
    }
    return [text.settled ? text : { ...text, settled: 'absent' as const }];
  });
  const same = next.length === stopped.length && next.every((text, i) => text === stopped[i]);
  return same ? stopped : next;
};

import { atom } from 'jotai';
import type { Room } from 'matrix-js-sdk';
import type { CalendarDate, Task } from '../../tasks/taskContent';
import type { RoomAgent } from '../agentEvents';
import type { ProviderId } from '../providers';
import type { Summary } from './readingApi';

export type Transcript = {
  /** The file's name, or the start of the message. */
  name: string;
  /** Tells it from other transcripts of the room. */
  id: string;
  /** The day it is probably from. */
  day: CalendarDate;
  /** Its text. Rejects when it is too long, or no text. */
  load: () => Promise<string>;
  /** The message in the room that holds it, and that message's thread. */
  source?: string;
  thread?: string;
};

/** What the reading sheet works on; it is open while set. */
export type ReadingTarget = { room: Room; agents: RoomAgent[] } & (
  | { kind: 'missed'; since: string }
  | { kind: 'transcript'; transcript: Transcript }
);

export const readingAtom = atom<ReadingTarget | undefined>(undefined);

export type Draft = Omit<Task, 'owner'> & {
  owner?: string;
  /** The name in the transcript, when no one person here goes by it. */
  ownerSaid?: string;
  passages: string[];
  chosen: boolean;
};

type MadeBy = { provider: ProviderId; model: string; unsourced: number };
export type ReadingAnswer =
  | { kind: 'sending' }
  | ({ kind: 'missed'; summary: Summary } & MadeBy)
  | ({ kind: 'transcript'; drafts: Draft[] } & MadeBy);

export const readingKey = ({ room, ...target }: ReadingTarget): string =>
  JSON.stringify([
    room.client.getUserId(),
    room.roomId,
    target.kind === 'missed' ? target.since : target.transcript.id,
  ]);

/**
 * Answers by `readingKey`, so that opening a message from a summary, or closing the sheet,
 * doesn't lose what was paid for. Only in memory: they can hold what encrypted rooms say.
 */
export const readingAnswersAtom = atom<Record<string, ReadingAnswer | undefined>>({});

/** Where the person was in each room when they opened it with something unread. */
export const missedSinceAtom = atom<Record<string, string | undefined>>({});

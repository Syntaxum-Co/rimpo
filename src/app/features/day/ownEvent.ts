import type { EventRef } from './accountList';

/** What the person has in their day besides the calendars they connected. */
export type OwnEvent =
  /** An appointment they made here. */
  | { kind: 'appointment'; ref: EventRef; room?: string }
  /** Time kept for a task. */
  | { kind: 'slot'; ref: EventRef; done: boolean }
  | { kind: 'reminder'; ref: EventRef; threadRootId?: string }
  /** A message the server will send. */
  | { kind: 'scheduled'; roomId: string; id: string };

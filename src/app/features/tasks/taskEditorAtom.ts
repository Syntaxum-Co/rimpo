import { atom } from 'jotai';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import type { TaskState } from './taskState';

/** What the task sheet works on; it is open while set. */
export type TaskEditorTarget =
  | { room: Room; source?: MatrixEvent; thread?: string }
  | { room: Room; taskId: string; state: TaskState };

export const taskEditorAtom = atom<TaskEditorTarget | undefined>(undefined);

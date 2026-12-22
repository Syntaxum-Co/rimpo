import type { CalendarDate, Task, TaskChange } from './taskContent';

export type TaskChangeRecord = {
  id: string;
  sender: string;
  /** When its sender's server took it. */
  ts: number;
  change: TaskChange;
};

export type TaskState = Pick<Task, 'title' | 'source'> & {
  owner: string;
  due?: CalendarDate;
  done: boolean;
  /** Who may change it. */
  editors: ReadonlySet<string>;
};

/**
 * Whoever made the task and everyone it was ever given to, by someone who could. It only grows,
 * so it comes out the same in whatever order the changes are read.
 */
const editorsOf = (task: Task, creator: string, changes: TaskChangeRecord[]): Set<string> => {
  const editors = new Set([creator, task.owner]);
  let size = 0;
  while (size !== editors.size) {
    size = editors.size;
    changes.forEach(({ sender, change }) => {
      if (change.owner && editors.has(sender)) editors.add(change.owner);
    });
  }
  return editors;
};

const byTime = (a: TaskChangeRecord, b: TaskChangeRecord): number => {
  if (a.ts !== b.ts) return a.ts - b.ts;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
};

/**
 * Where a task stands. Each of done, owner and date has the value of the last change that names
 * it, so two people changing different things at once both get their way. "Last" is by the
 * servers' time and then by event ID: every client has both, unlike the order of arrival.
 */
export const settleTask = (task: Task, creator: string, changes: TaskChangeRecord[]): TaskState => {
  const editors = editorsOf(task, creator, changes);
  const state = {
    done: false,
    owner: task.owner,
    due: task.due as CalendarDate | null | undefined,
  };
  changes
    .filter(({ sender }) => editors.has(sender))
    .sort(byTime)
    .forEach(({ change }) => Object.assign(state, change));
  return {
    title: task.title,
    source: task.source,
    done: state.done,
    owner: state.owner,
    due: state.due ?? undefined,
    editors,
  };
};

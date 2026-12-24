import { useCallback, useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';
import { atom, useAtom, useAtomValue } from 'jotai';
import { useQueries } from '@tanstack/react-query';
import { ClientEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { useAccountData } from '../../hooks/useAccountData';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { MAX_MY_TASKS, MY_TASKS_EVENT, parseMyTasks, taskKey, TaskRef } from './taskIndex';
import { NewTask, newTasksAtom } from './newTasks';
import { calendarDay, TaskGroup, taskGroup, TASK_GROUPS } from './taskDates';
import { taskStateOf } from './taskEvents';
import type { TaskState } from './taskState';
import { getTaskTracker } from './TaskTracker';
import { taskQuery, useTaskUpdates } from './useTask';

export type MyTask = {
  key: string;
  room: Room;
  eventId: string;
  /** The thread it is in. */
  threadId?: string;
  ts: number;
  state: TaskState;
};

/** What a list shows: tasks, and those still on their way to the server. */
export type TaskListRow = MyTask | NewTask;
const dueOf = (row: TaskListRow) => ('state' in row ? row.state.due : row.task.due);

const NO_GAPS: string[] = [];
const NONE_FOUND: TaskRef[] = [];
/** Marked done here today: they stay in reach, so a slip can be undone. */
const keptTasksAtom = atom<{ day: string; refs: TaskRef[] }>({ day: '', refs: [] });
const NONE_KEPT: TaskRef[] = [];
const nothing = () => () => undefined;

/** The person's open tasks in the rooms they are in, by date. */
export const useMyTasks = () => {
  const mx = useMatrixClient();
  const me = mx.getSafeUserId();
  const today = calendarDay(useMinuteNow());
  const event = useAccountData(MY_TASKS_EVENT);
  const listed = useMemo(() => parseMyTasks(event?.getContent()), [event]);
  const [keptOn, setKept] = useAtom(keptTasksAtom);
  const kept = keptOn.day === today ? keptOn.refs : NONE_KEPT;
  useTaskUpdates();
  // A room that was left takes its tasks with it; one that syncs later brings them.
  const [, update] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    mx.on(RoomEvent.MyMembership, update);
    mx.on(ClientEvent.Room, update);
    return () => {
      mx.off(RoomEvent.MyMembership, update);
      mx.off(ClientEvent.Room, update);
    };
  }, [mx]);

  const tracker = getTaskTracker(mx);
  // Writing the account's list and reading it back takes a while.
  const found = useSyncExternalStore(
    tracker?.subscribe ?? nothing,
    tracker?.getFound ?? (() => NONE_FOUND)
  );
  const fresh = useAtomValue(newTasksAtom);

  const refs = [
    ...new Map([...listed, ...found, ...kept].map((ref) => [taskKey(ref), ref])).values(),
  ];
  const joined = refs.flatMap((ref) => {
    const room = mx.getRoom(ref.room_id);
    return room?.getMyMembership() === 'join' ? [{ ref, room }] : [];
  });
  const answers = useQueries({
    queries: joined.map(({ ref, room }) => taskQuery(mx, room, ref.event_id)),
  });

  const tasks: MyTask[] = [];
  let loading = 0;
  let unread = 0;
  answers.forEach(({ data, isPending, isError }, index) => {
    const { ref, room } = joined[index];
    const key = taskKey(ref);
    if (isPending) loading += 1;
    else if (isError || data?.locked) unread += 1;
    const task = data?.event;
    const state = task && !data.locked && taskStateOf(room, task, data.changes);
    if (!state || state.owner !== me) return;
    if (state.done && !kept.some((other) => taskKey(other) === key)) return;
    const root = task.threadRootId;
    const threadId = root === ref.event_id ? undefined : root;
    tasks.push({ key, room, eventId: ref.event_id, threadId, ts: task.getTs(), state });
  });
  const byDate = (a: TaskListRow, b: TaskListRow) =>
    (dueOf(a) ?? '').localeCompare(dueOf(b) ?? '') || b.ts - a.ts;
  tasks.sort(byDate);
  const open = tasks.filter(({ state }) => !state.done);
  // One that just got its ID may be in both for a moment.
  const waiting = fresh.filter(({ event: sent }) =>
    tasks.every((task) => task.eventId !== sent?.getId())
  );
  const all: TaskListRow[] = [...open, ...waiting].sort(byDate);
  const groups: { group: TaskGroup; tasks: MyTask[]; rows: TaskListRow[] }[] = TASK_GROUPS.map(
    (group) => {
      const isIn = (row: TaskListRow) => taskGroup(dueOf(row), today) === group;
      return { group, tasks: open.filter(isIn), rows: all.filter(isIn) };
    }
  ).filter((group) => group.rows.length > 0);

  const keep = useCallback(
    (ref: TaskRef) =>
      setKept(({ day, refs: before }) => ({
        day: today,
        refs: [
          ...(day === today ? before : []).filter((other) => taskKey(other) !== taskKey(ref)),
          ref,
        ],
      })),
    [setKept, today]
  );
  const retry = () => {
    answers.forEach(({ refetch, isError, data }) => {
      if (isError || data?.locked) refetch();
    });
  };

  const gaps = useSyncExternalStore(
    tracker?.subscribe ?? nothing,
    tracker?.getGaps ?? (() => NO_GAPS)
  );
  return {
    groups,
    /** Marked done on this device today. */
    done: tasks.filter(({ state }) => state.done),
    loading,
    /** Tasks this device couldn't get or read. */
    unread,
    retry,
    keep,
    full: listed.length >= MAX_MY_TASKS,
    /** Rooms with messages that were too many to look through. */
    gaps,
    readGaps: () => tracker?.readGaps() ?? Promise.resolve(),
  };
};

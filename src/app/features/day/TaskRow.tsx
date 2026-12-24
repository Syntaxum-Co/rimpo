import React, { useState } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { mDirectAtom } from '../../state/mDirectList';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { calendarDay } from '../tasks/taskDates';
import { TaskCheck } from '../tasks/TaskCheck';
import type { TaskRef } from '../tasks/taskIndex';
import type { NewTask } from '../tasks/newTasks';
import type { MyTask } from '../tasks/useMyTasks';
import { useSendTaskChange, useToggleTask } from '../tasks/useTask';
import { dueWords } from './dayWords';
import { useNewTask } from './useNewTask';
import { useTellChange } from './useTellChange';
import * as css from './Day.css';

/** Where something is: "#room", the person, or only the reader. */
export const usePlaceName = (): ((room: Room) => string) => {
  const { t } = useTranslation();
  const directs = useAtomValue(mDirectAtom);
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  return (room) => {
    if (room.roomId === notesRoomId) return t('Notes.only_you');
    return directs.has(room.roomId) ? room.name : `#${room.name}`;
  };
};

export const refOf = ({ room, eventId }: Pick<MyTask, 'room' | 'eventId'>): TaskRef => ({
  room_id: room.roomId,
  event_id: eventId,
});

/** What a task carries while it is dragged to a free time. */
export const TASK_DRAG_TYPE = 'application/x-rimpo-task';

type TaskRowProps = {
  task: MyTask;
  now: number;
  /** The heading above already says when. */
  hideDue?: boolean;
  chosen?: boolean;
  draggable?: boolean;
  onOpen: (ref: TaskRef) => void;
  /** Called as it is marked done, so it stays in reach. */
  onKeep: (ref: TaskRef) => void;
};

/** One of the person's tasks: the circle marks it done, the words open it. */
export function TaskRow({ task, now, hideDue, chosen, draggable, onOpen, onKeep }: TaskRowProps) {
  const { t, i18n } = useTranslation();
  const tell = useTellChange();
  const place = usePlaceName();
  const send = useSendTaskChange();
  const { room, eventId, state } = task;
  const { done, toggle } = useToggleTask(room, eventId, state);
  const [leaving, setLeaving] = useState(false);
  const late = !!state.due && !done && state.due < calendarDay(now);
  const due = state.due && !hideDue ? dueWords(t, i18n.language, state.due, now) : undefined;
  const facts = [
    late && state.due
      ? t('Tasks.overdue_since', { date: dueWords(t, i18n.language, state.due, now) })
      : due,
    place(room),
  ].filter(Boolean);

  const check = async () => {
    if (leaving) return;
    const next = !done;
    if (next) onKeep(refOf(task));
    setLeaving(true);
    const toggled = toggle();
    tell(
      toggled.then((worked) => {
        if (!worked) throw new Error('Not sent');
      }),
      next ? t('Day.done') : t('Day.reopened'),
      () => send(room, eventId, state.title, { done: !next })
    );
    await toggled;
    setLeaving(false);
  };

  return (
    <li>
      <div
        className={classNames(css.Task, leaving && css.TaskLeaving)}
        data-task={done ? 'done' : 'open'}
        data-chosen={chosen}
        draggable={draggable || undefined}
        onDragStart={(evt) => {
          const { dataTransfer } = evt;
          dataTransfer.setData(TASK_DRAG_TYPE, JSON.stringify(refOf(task)));
          dataTransfer.effectAllowed = 'move';
        }}
      >
        <TaskCheck
          title={state.title}
          done={done}
          disabled={!room.maySendMessage()}
          onToggle={check}
        />
        <button type="button" className={css.TaskText} onClick={() => onOpen(refOf(task))}>
          <span className={classNames(css.TaskTitle, done && [css.Dimmed, css.Struck])} dir="auto">
            {state.title}
          </span>
          <span className={classNames(css.TaskFacts, late && css.TaskLate)}>
            {facts.join(' · ')}
          </span>
        </button>
      </div>
    </li>
  );
}

/** A task the server doesn't have yet, in the place it will keep once it does. */
export function NewTaskRow({
  row,
  now,
  hideDue,
}: {
  row: NewTask;
  now: number;
  hideDue?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const place = usePlaceName();
  const { sendAgain, discard } = useNewTask();
  const { key, task, roomId, failed } = row;
  const room = roomId ? mx.getRoom(roomId) : null;
  const facts = [
    task.due && !hideDue && dueWords(t, i18n.language, task.due, now),
    room ? place(room) : t('Notes.only_you'),
  ].filter(Boolean);
  return (
    <li>
      <div className={css.Task} data-task={failed ? 'unsent' : 'sending'}>
        <TaskCheck title={task.title} done={false} disabled onToggle={() => undefined} />
        <div className={css.TaskText} style={{ cursor: 'default' }}>
          <span className={css.TaskTitle} dir="auto">
            {task.title}
          </span>
          <span className={css.TaskFacts}>
            {facts.join(' · ')}
            {!failed && <span className={css.Sending}> · {t('Message.send_status.sending')}</span>}
          </span>
          {failed && (
            <span className={css.Unsent} role="alert">
              <span className={css.TaskLate}>{t('Message.send_status.not_sent')}</span>
              <button type="button" className={css.Link} onClick={() => sendAgain(key, task)}>
                {t('Message.send_status.retry')}
              </button>
              <button type="button" className={css.Link} onClick={() => discard(key)}>
                {t('Message.send_status.delete')}
              </button>
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

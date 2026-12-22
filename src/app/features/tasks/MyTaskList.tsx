import React, { useState } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { EmptyState, Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { mDirectAtom } from '../../state/mDirectList';
import type { TaskRef } from './taskIndex';
import { calendarDay, formatDay, TaskGroup } from './taskDates';
import { TaskCheck } from './TaskCheck';
import { MyTask, useMyTasks } from './useMyTasks';
import { useToggleTask } from './useTask';
import * as css from './MyTaskList.css';

const GROUP_TITLES: Record<TaskGroup, string> = {
  overdue: 'Tasks.group.overdue',
  today: 'Tasks.today',
  week: 'Tasks.group.week',
  later: 'Tasks.group.later',
  none: 'Tasks.no_date',
};

type MyTaskRowProps = { task: MyTask; group: TaskGroup; onKeep: (ref: TaskRef) => void };
function MyTaskRow({ task, group, onKeep }: MyTaskRowProps) {
  const { t, i18n } = useTranslation();
  const { navigateRoom, navigateThread } = useRoomNavigate();
  const { room, eventId, threadId, state } = task;
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const { done, toggle, failed } = useToggleTask(room, eventId, state);
  const place = direct ? room.name : `#${room.name}`;
  // The group's title already says "today".
  const day =
    state.due && group !== 'today'
      ? formatDay(state.due, i18n.language, calendarDay(Date.now()))
      : undefined;

  return (
    <li>
      <div className={css.Item} data-task={done ? 'done' : 'open'}>
        <TaskCheck
          title={state.title}
          done={done}
          disabled={!room.maySendMessage()}
          onToggle={() => {
            onKeep({ room_id: room.roomId, event_id: eventId });
            toggle();
          }}
        />
        <button
          type="button"
          className={css.Row}
          onClick={() =>
            threadId ? navigateThread(room.roomId, threadId) : navigateRoom(room.roomId, eventId)
          }
        >
          <span className={classNames(css.Title, done && css.TitleDone)} dir="auto">
            {state.title}
          </span>
          <span className={css.Facts}>{day ? `${day} · ${place}` : place}</span>
        </button>
      </div>
      {failed && (
        <p role="alert" className={css.Failed}>
          {t('Tasks.failed')}
        </p>
      )}
    </li>
  );
}

/** The person's open tasks in every room, what is late first. */
export function MyTaskList() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const { groups, loading, unread, retry, keep, full, gaps, readGaps } = useMyTasks();
  const [looking, setLooking] = useState(false);
  const rooms = gaps.flatMap((roomId) => mx.getRoom(roomId)?.name ?? []);

  const lookFurther = async () => {
    if (looking) return;
    setLooking(true);
    await readGaps().catch(() => undefined);
    if (alive()) setLooking(false);
  };

  return (
    <div className={css.List}>
      {rooms.length > 0 && (
        <Notice
          role="status"
          action={
            <button
              type="button"
              className={textButton}
              aria-disabled={looking || undefined}
              onClick={lookFurther}
            >
              {looking ? t('Tasks.looking') : t('Tasks.look_further')}
            </button>
          }
        >
          {t('Tasks.gaps', { rooms: rooms.join(', ') })}
        </Notice>
      )}
      {unread > 0 && (
        <Notice
          action={
            <button type="button" className={textButton} onClick={retry}>
              {t('Tasks.retry')}
            </button>
          }
        >
          {t('Tasks.unread', { count: unread })}
        </Notice>
      )}
      {full && <Notice role="status">{t('Tasks.full')}</Notice>}
      {groups.map(({ group, tasks }) => (
        <section key={group} aria-labelledby={`tasks-${group}`}>
          <h2
            id={`tasks-${group}`}
            className={classNames(css.GroupTitle, group === 'overdue' && css.GroupLate)}
          >
            {t(GROUP_TITLES[group])}
          </h2>
          <ul className={css.Items}>
            {tasks.map((task) => (
              <MyTaskRow key={task.key} task={task} group={group} onKeep={keep} />
            ))}
          </ul>
        </section>
      ))}
      {loading > 0 && <SkeletonRows count={Math.min(loading, 3)} avatar="person" />}
      {groups.length === 0 && loading === 0 && unread === 0 && (
        <EmptyState
          icon={Icons.Tasks}
          title={t('Tasks.empty_title')}
          text={t('Tasks.empty_text')}
        />
      )}
    </div>
  );
}

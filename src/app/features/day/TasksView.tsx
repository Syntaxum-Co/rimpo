import React, { useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import type { TaskGroup } from '../tasks/taskDates';
import type { TaskRef } from '../tasks/taskIndex';
import { useMyTasks } from '../tasks/useMyTasks';
import { useDayLayers } from './layerState';
import { QuickAdd } from './QuickAdd';
import { TaskFacts, useMyTask } from './TaskFacts';
import { NewTaskRow, TaskRow } from './TaskRow';
import * as css from './Day.css';

const GROUP_TITLES: Record<TaskGroup, string> = {
  overdue: 'Tasks.group.overdue',
  today: 'Tasks.today',
  week: 'Tasks.group.week',
  later: 'Tasks.group.later',
  none: 'Tasks.no_date',
};
/** Below this the panel would leave no room for the list. */
const WIDE = '(min-width: 941px)';

/** What this device may be missing, over the list. */
function TaskNotices({ mine }: { mine: ReturnType<typeof useMyTasks> }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const { unread, retry, full, gaps, readGaps } = mine;
  const [looking, setLooking] = useState(false);
  const rooms = gaps.flatMap((roomId) => mx.getRoom(roomId)?.name ?? []);
  const lookFurther = async () => {
    if (looking) return;
    setLooking(true);
    await readGaps().catch(() => undefined);
    if (alive()) setLooking(false);
  };
  return (
    <>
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
    </>
  );
}

/** The person's tasks from every room, what is late first, with one of them beside the list. */
export function TasksView() {
  const { t } = useTranslation();
  const now = useMinuteNow();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const { open } = useDayLayers();
  const mine = useMyTasks();
  const { groups, done, loading, unread, keep } = mine;
  const [chosen, setChosen] = useState<TaskRef>();
  const task = useMyTask(chosen);

  const show = (ref: TaskRef) => {
    if (!phone && window.matchMedia(WIDE).matches) setChosen(ref);
    else open({ kind: 'task', task: ref });
  };
  const lists = [
    ...groups.map(({ group, rows }) => ({ key: group, title: t(GROUP_TITLES[group]), rows })),
    ...(done.length > 0 ? [{ key: 'done', title: t('Day.tasks.done_today'), rows: done }] : []),
  ];

  return (
    <div className={css.Two} data-day-tasks>
      <div className={css.ListArea}>
        <div className={css.ListWidth}>
          <QuickAdd />
          <TaskNotices mine={mine} />
          {lists.map(({ key, title, rows }) => (
            <section key={key} className={css.Group} aria-labelledby={`tasks-${key}`}>
              <h2
                id={`tasks-${key}`}
                className={classNames(css.Part, key === 'overdue' && css.PartLate)}
              >
                {title}
              </h2>
              <ul className={css.Rows}>
                {rows.map((each) => {
                  const hideDue = key === 'today' || key === 'none' || key === 'done';
                  return 'state' in each ? (
                    <TaskRow
                      key={each.key}
                      task={each}
                      now={now}
                      hideDue={hideDue}
                      chosen={!!task && task.key === each.key}
                      onOpen={show}
                      onKeep={keep}
                    />
                  ) : (
                    <NewTaskRow key={each.key} row={each} now={now} hideDue={hideDue} />
                  );
                })}
              </ul>
            </section>
          ))}
          {loading > 0 && <SkeletonRows count={Math.min(loading, 3)} avatar="person" />}
          {lists.length === 0 && loading === 0 && unread === 0 && (
            <p className={css.Nothing} data-empty-state>
              <strong className={css.NothingTitle}>{t('Tasks.empty_title')}</strong>
              {t('Day.tasks.empty_text')}
            </p>
          )}
        </div>
      </div>
      {task && !phone && (
        // Escape from anywhere in it closes it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <aside
          key={task.key}
          className={css.Panel}
          aria-label={t('Tasks.task')}
          onKeyDown={(evt) => {
            if (evt.key === 'Escape') setChosen(undefined);
          }}
        >
          <div className={css.PanelHead}>
            <h2 className={classNames(css.Part, css.PartName)}>{t('Tasks.task')}</h2>
            <button
              type="button"
              className={css.IconButton}
              aria-label={t('Room.saved.close')}
              onClick={() => setChosen(undefined)}
            >
              <Icon size="200" src={Icons.Cross} />
            </button>
          </div>
          <TaskFacts task={task} onLeave={() => undefined} />
        </aside>
      )}
    </div>
  );
}

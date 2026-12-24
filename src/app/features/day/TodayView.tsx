import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../icons';
import { useNameList } from '../../hooks/useNameList';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { getDayAgendaPath, getDayNotePath, getDayTasksPath } from '../../pages/pathUtils';
import { Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { groupByDay } from '../calendar/agendaDays';
import { eventTitle, formatTime } from '../calendar/eventWords';
import { addDays, calendarDay, TaskGroup } from '../tasks/taskDates';
import { useMyTasks } from '../tasks/useMyTasks';
import { useSendTaskChange } from '../tasks/useTask';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { DayLine } from './DayLine';
import { useDayLayers, useDayToast } from './layerState';
import { isMoment, planDay } from './dayPlan';
import { dayTitle } from './dayWords';
import { noteExcerpt } from './noteDoc';
import { NewTaskRow, TaskRow } from './TaskRow';
import { useDayEvents } from './useDayEvents';
import { useNotePages } from './useNotePages';
import * as css from './Day.css';

const RECENT_NOTES = 3;
const NOTHING: never[] = [];

/** Brings every late task that is the person's to change to today. */
function BringLate({ tasks }: { tasks: ReturnType<typeof useMyTasks>['groups'][number]['tasks'] }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const send = useSendTaskChange();
  const toast = useDayToast();
  const [busy, setBusy] = useState(false);
  const mine = tasks.filter(
    ({ room, state }) => state.editors.has(mx.getSafeUserId()) && room.maySendMessage()
  );
  if (mine.length === 0) return null;
  const moveAll = (dueOf: (task: typeof mine[number]) => string | undefined) =>
    Promise.allSettled(
      mine.map((task) => send(task.room, task.eventId, task.state.title, { due: dueOf(task) }))
    );
  const bring = async () => {
    setBusy(true);
    const today = calendarDay(Date.now());
    const results = await moveAll(() => today);
    setBusy(false);
    if (results.some(({ status }) => status === 'rejected')) {
      toast(t('Tasks.failed'));
      return;
    }
    toast(t('Day.brought', { count: mine.length }), async () => {
      const undone = await moveAll(({ state }) => state.due);
      if (undone.some(({ status }) => status === 'rejected')) toast(t('Tasks.failed'));
    });
  };
  return (
    <button type="button" className={css.Link} disabled={busy} onClick={bring}>
      {t('Day.bring_late', { count: mine.length })}
    </button>
  );
}

/** The day at a glance: its hours, the tasks due and the last notes. */
export function TodayView() {
  const { t, i18n } = useTranslation();
  const listNames = useNameList();
  const navigate = useNavigate();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const now = useMinuteNow();
  const today = calendarDay(now);
  const tomorrow = addDays(today, 1);
  const { events, failed, reload } = useDayEvents(today, tomorrow);
  const { open } = useDayLayers();
  const { groups, done, loading, keep } = useMyTasks();
  const { pages } = useNotePages();

  const days = useMemo(
    () => groupByDay(events, { first: today, last: tomorrow }),
    [events, today, tomorrow]
  );
  const plan = useMemo(
    () => planDay(days.find(({ day }) => day === today)?.events ?? NOTHING, now),
    [days, today, now]
  );
  const next = days.find(({ day }) => day === tomorrow)?.events ?? [];
  const firstNext = next.find(({ from }) => from !== undefined) ?? next[0];

  const rowsOf = (group: TaskGroup) => groups.find((each) => each.group === group)?.rows ?? [];
  const late = groups.find(({ group }) => group === 'overdue')?.tasks ?? [];
  const due = [...rowsOf('overdue'), ...rowsOf('today')];
  // One that wasn't sent needs an answer, whatever its day.
  const unsent = groups.flatMap(({ rows }) =>
    rows.filter((row) => 'failed' in row && row.failed && !due.includes(row))
  );
  const left = plan.rows.filter((row) => row.kind === 'item' && !isMoment(row.item)).length;
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);

  const ahead = [
    left > 0 && t('Day.summary.appointments', { count: left }),
    due.length > 0 && t('Day.summary.tasks', { count: due.length }),
  ].filter((part): part is string => !!part);
  const summary = [
    ahead.length > 0
      ? t('Day.summary.ahead', {
          things: listNames(ahead),
        })
      : t('Day.summary.nothing'),
    plan.longest &&
      t('Day.summary.longest', { from: time(plan.longest.from), to: time(plan.longest.to) }),
  ].filter(Boolean);

  // The line says so by itself.
  const empty = ahead.length === 0 && plan.rows.length === 0;

  return (
    <div className={css.Scroll} data-day-today>
      <div className={css.Today}>
        <header className={css.Hello}>
          <div className={css.HelloText}>
            {!phone && <h1 className={css.HelloTitle}>{dayTitle(i18n.language, today)}</h1>}
            {!empty && <p className={css.Summary}>{summary.join(' ')}</p>}
          </div>
          {!phone && (
            <div className={css.HelloActions}>
              <button
                type="button"
                className={css.Button}
                onClick={() => navigate(getDayNotePath('new'))}
              >
                <Icon size="200" src={Icons.Notes} />
                {t('Day.notes.new')}
              </button>
              <button
                type="button"
                className={css.Button}
                onClick={() => open({ kind: 'new_task', due: today })}
              >
                <Icon size="200" src={Icons.Plus} />
                {t('Day.tasks.new')}
              </button>
            </div>
          )}
        </header>
        <section className={css.Line} aria-label={t('Day.line')}>
          {failed && (
            <Notice
              action={
                <button type="button" className={textButton} onClick={reload}>
                  {t('Tasks.retry')}
                </button>
              }
            >
              {t('Calendar.failed')}
            </Notice>
          )}
          <DayLine plan={plan} now={now} quiet={due.length > 0} />
          <div className={css.Later}>
            <div className={css.Part}>
              <h2 className={css.PartName}>{t('Tasks.tomorrow')}</h2>
              <button
                type="button"
                className={css.Link}
                onClick={() => navigate(getDayAgendaPath(tomorrow, 'day'))}
              >
                {t('Day.see_day')}
              </button>
            </div>
            <p className={css.LaterText}>
              {!firstNext && t('Day.tomorrow_nothing')}
              {firstNext &&
                firstNext.from === undefined &&
                t('Day.tomorrow_whole', { title: eventTitle(t, firstNext.event) })}
              {firstNext?.from !== undefined &&
                `${t('Day.tomorrow_count', { count: next.length })} ${t('Day.tomorrow_first', {
                  title: eventTitle(t, firstNext.event),
                  time: time(firstNext.from),
                })}`}
            </p>
          </div>
        </section>
        <aside className={css.Aside} aria-label={t('Day.beside')}>
          <div className={classNames(css.Part, css.PartWraps)}>
            <h2 className={css.PartName}>{t('Day.tasks_today')}</h2>
            <BringLate tasks={late} />
          </div>
          <ul className={css.Rows}>
            {[...unsent, ...due].map((task) =>
              'failed' in task ? (
                <NewTaskRow
                  key={task.key}
                  row={task}
                  now={now}
                  hideDue={!task.task.due || task.task.due === today}
                />
              ) : (
                <TaskRow
                  key={task.key}
                  task={task}
                  now={now}
                  hideDue={!late.includes(task)}
                  draggable={!phone}
                  onOpen={(ref) => open({ kind: 'task', task: ref })}
                  onKeep={keep}
                />
              )
            )}
          </ul>
          {due.length === 0 && loading > 0 && <SkeletonRows count={2} avatar="person" />}
          {due.length === 0 && loading === 0 && (
            <p className={css.Nothing}>
              <strong className={css.NothingTitle}>
                {done.length > 0 ? t('Day.all_done') : t('Day.no_tasks_today')}
              </strong>
              {t('Day.no_tasks_text')}
            </p>
          )}
          {done.length > 0 && (
            <button type="button" className={css.Early} onClick={() => navigate(getDayTasksPath())}>
              {t('Day.done_today', { count: done.length })}
            </button>
          )}
          {pages.length > 0 && (
            <>
              <h2 className={classNames(css.Part, css.Later)}>{t('Day.notes.recent')}</h2>
              {pages.slice(0, RECENT_NOTES).map(({ ref, doc }) => (
                <Link key={ref.event_id} className={css.NoteMini} to={getDayNotePath(ref.event_id)}>
                  <span className={classNames(css.TaskTitle, css.Cut)} dir="auto">
                    {doc.title.trim() || t('Day.notes.untitled')}
                  </span>
                  <span className={classNames(css.TaskFacts, css.Cut)} dir="auto">
                    {noteExcerpt(doc) || t('Day.notes.empty')}
                  </span>
                </Link>
              ))}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

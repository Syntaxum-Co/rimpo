import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { getDayAgendaPath, getDayTasksPath } from '../../pages/pathUtils';
import { EmptyState, Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { useDayLayers } from '../day/layerState';
import { TaskRow } from '../day/TaskRow';
import { useDayEvents, useTaskCounts } from '../day/useDayEvents';
import { WeekStrip } from '../day/WeekStrip';
import * as listCss from '../tasks/MyTaskList.css';
import type { DayAgendaPathSearchParams } from '../../pages/paths';
import type { CalendarDate } from '../tasks/taskContent';
import type { TaskRef } from '../tasks/taskIndex';
import { addDays, calendarDay } from '../tasks/taskDates';
import { dayLabel } from '../tasks/taskWords';
import { MyTask, useMyTasks } from '../tasks/useMyTasks';
import { AskAgenda } from './AskAgenda';
import {
  agendaDays,
  AgendaView,
  daysIn,
  eventKey,
  EventOnDay,
  groupByDay,
  isNow,
  isOver,
  LONG_AGENDA,
  SHORT_AGENDA,
  stepFocus,
  viewSpan,
} from './agendaDays';
import { AgendaToolbar } from './AgendaToolbar';
import { CalendarEvent, SERVICE_NAMES } from './calendarApi';
import { ConnectCalendars } from './ConnectCalendars';
import { eventIcon, eventTitle, formatTime } from './eventWords';
import { MonthDays } from './MonthDays';
import { MonthGrid } from './MonthGrid';
import { swipeSteps } from './swipe';
import { TimeGrid } from './TimeGrid';
import { useAgendaAgents } from './useCalendars';
import * as css from './Agenda.css';
import * as gridCss from './CalendarGrid.css';

const MINUTE_MS = 60_000;
const NOTHING: EventOnDay[] = [];

type EventRowProps = {
  item: EventOnDay;
  now: number;
  showService: boolean;
  onOpen: (event: CalendarEvent) => void;
};
function EventRow({ item, now, showService, onOpen }: EventRowProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { event, from, to } = item;
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const current = isNow(event, now);
  const icon = eventIcon(event);
  const facts = [
    event.place,
    event.tentative && t('Calendar.tentative'),
    event.free && t('Calendar.free'),
    showService && event.service && SERVICE_NAMES[event.service],
  ].filter((fact): fact is string => !!fact);

  return (
    <li>
      <button
        type="button"
        className={classNames(css.Event, isOver(event, now) && css.EventOver)}
        data-agenda-event={event.own?.kind ?? event.service}
        onClick={() => onOpen(event)}
      >
        <span className={css.Time}>
          {from === undefined && to === undefined && <span>{t('Calendar.all_day')}</span>}
          {from !== undefined && <span>{time(from)}</span>}
          {to !== undefined && to !== from && (
            <span className={classNames(from !== undefined && css.TimeEnd)}>
              {from === undefined ? t('Calendar.until', { time: time(to) }) : time(to)}
            </span>
          )}
        </span>
        <span
          className={classNames(
            css.What,
            event.tentative && css.WhatTentative,
            event.free && css.WhatFree
          )}
        >
          <span className={css.Title} dir="auto">
            {icon && <Icon className={gridCss.BlockIcon} size="100" src={icon} />}
            {eventTitle(t, event)}
          </span>
          {(current || facts.length > 0) && (
            <span className={css.Facts}>
              {current && <span className={css.Now}>{t('Calendar.now')}</span>}
              {current && facts.length > 0 && ' · '}
              {facts.join(' · ')}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/** What a day has: events by the hour, then the tasks due. */
function DayItems({
  events,
  tasks,
  now,
  showService,
  onKeep,
}: {
  events: EventOnDay[];
  tasks: MyTask[];
  now: number;
  showService: boolean;
  onKeep: (ref: TaskRef) => void;
}) {
  const { open } = useDayLayers();
  return (
    <>
      {events.length > 0 && (
        <ul className={css.Events}>
          {events.map((item) => (
            <EventRow
              key={eventKey(item.event)}
              item={item}
              now={now}
              showService={showService}
              onOpen={(event) => open({ kind: 'event', event })}
            />
          ))}
        </ul>
      )}
      {tasks.length > 0 && (
        <ul className={css.Events}>
          {tasks.map((task) => (
            <TaskRow
              key={task.key}
              task={task}
              now={now}
              hideDue
              onOpen={(ref) => open({ kind: 'task', task: ref })}
              onKeep={onKeep}
            />
          ))}
        </ul>
      )}
    </>
  );
}

type AgendaListProps = {
  /** Opened from the page's header. */
  managing: boolean;
  onManage: (open: boolean) => void;
  /** The day to look at; today when left out. */
  focus?: CalendarDate;
  onFocus: (day: CalendarDate | undefined) => void;
  /** The calendars can be managed from here: the phone has no header for it. */
  offered?: boolean;
};

/** The person's days: their own appointments and tasks, and every calendar they connected. */
export function AgendaList({ managing, onManage, focus, onFocus, offered }: AgendaListProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const now = useMinuteNow();
  const today = calendarDay(now);
  const [chosenView, setChosenView] = useSetting(settingsAtom, 'agendaView');
  const [params, setParams] = useSearchParams();
  const VIEW = 'view' satisfies keyof DayAgendaPathSearchParams;
  const view = params.get(VIEW) === 'day' ? 'day' : chosenView;
  const setView = (next: AgendaView) => {
    setChosenView(next);
    if (!params.has(VIEW)) return;
    const others = new URLSearchParams(params);
    others.delete(VIEW);
    setParams(others, { replace: true });
  };
  const [count, setCount] = useState(SHORT_AGENDA);
  const { open } = useDayLayers();
  const day = focus ?? today;
  const weekStart = dayjs().startOf('week').day();
  // On the phone a day comes with its week, to move about in.
  const strip = phone && view === 'day';
  const [first, last] =
    view === 'list'
      ? [today, addDays(today, count - 1)]
      : viewSpan(strip ? 'week' : view, day, weekStart);
  const { events, answer, calendars, loading, failed, reload } = useDayEvents(first, last);
  const agents = useAgendaAgents();
  const [asking, setAsking] = useState(false);
  const groups = useMemo(() => groupByDay(events, { first, last }), [events, first, last]);
  const span = useMemo(() => daysIn([first, last]), [first, last]);
  const oneDay = useMemo(() => [day], [day]);
  const tasks = useTaskCounts();
  const { groups: taskGroups, done, loading: tasksLoading, keep } = useMyTasks();
  const tasksOn = (on: CalendarDate) =>
    [...taskGroups.flatMap((group) => group.tasks), ...done].filter(
      ({ state }) => state.due === on
    );
  // Over the week or the month it was chosen in, so back returns there.
  const openDay = (picked: CalendarDate) => navigate(getDayAgendaPath(picked, 'day'));
  const openEvent = (event: CalendarEvent) => open({ kind: 'event', event });
  const openTasks = () => navigate(getDayTasksPath());

  const connected = calendars.filter((calendar) => calendar.connected);
  const readable = connected.some((calendar) => !calendar.sign_in_again);
  const onAsk = agents.length > 0 && readable ? () => setAsking(true) : undefined;
  const retry = (
    <button type="button" className={textButton} onClick={reload}>
      {t('Tasks.retry')}
    </button>
  );
  const manage = () => onManage(true);
  const step = (to: 1 | -1) => {
    if (view === 'list') return;
    const next = stepFocus(strip ? 'week' : view, day, to);
    // This month opens on today, and any other on its first day.
    onFocus(view === 'month' && next.slice(0, 7) === today.slice(0, 7) ? undefined : next);
  };
  // Each view starts at its top.
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [view]);

  const chosen = groups.find((group) => group.day === day)?.events ?? NOTHING;
  const chosenTasks = view === 'month' ? tasksOn(day) : [];
  const listed =
    view === 'list'
      ? span
          .map((each) => ({
            day: each,
            events: groups.find((group) => group.day === each)?.events ?? NOTHING,
            tasks: tasksOn(each),
          }))
          .filter((each) => each.events.length + each.tasks.length > 0)
      : [];
  const unconnected = !!answer && calendars.length > 0 && connected.length === 0;

  return (
    <div
      ref={scroll}
      className={
        view === 'list' || (phone && view === 'month')
          ? gridCss.ListFill
          : classNames(gridCss.Fill, phone && gridCss.FillPhone)
      }
      aria-busy={loading}
      data-agenda={view}
    >
      <AgendaToolbar
        view={view}
        onView={setView}
        focus={day}
        span={[first, last]}
        onStep={step}
        onToday={() => onFocus(undefined)}
        onAsk={onAsk}
        onManage={offered ? manage : undefined}
        byWeek={strip}
      />
      {view === 'list' && onAsk && (
        <button type="button" className={css.Ask} onClick={onAsk}>
          <Icon size="200" src={Icons.Bot} />
          {t('Calendar.ask')}
        </button>
      )}
      {failed && <Notice action={retry}>{t('Calendar.failed')}</Notice>}
      {connected
        .filter((calendar) => calendar.sign_in_again)
        .map(({ service }) => (
          <Notice
            key={service}
            role="status"
            action={
              <button type="button" className={textButton} onClick={manage}>
                {t('Calendar.sign_in')}
              </button>
            }
          >
            {t('Calendar.expired_notice', { name: SERVICE_NAMES[service] })}
          </Notice>
        ))}
      {answer?.unavailable.map((service) => (
        <Notice key={service} action={retry}>
          {t('Calendar.unavailable', { name: SERVICE_NAMES[service] })}
        </Notice>
      ))}
      {answer?.more && <Notice role="status">{t('Calendar.more')}</Notice>}
      {strip && (
        <WeekStrip
          days={span}
          chosen={day}
          today={today}
          agenda={groups}
          tasks={tasks}
          onDay={onFocus}
          swipe={swipeSteps(step)}
        />
      )}
      {(view === 'day' || view === 'week') && (
        <TimeGrid
          days={strip ? oneDay : span}
          agenda={groups}
          now={now}
          ready={!loading}
          onEvent={openEvent}
          onDay={openDay}
          tasks={tasks}
          onTasks={openTasks}
          swipe={strip ? swipeSteps((to) => onFocus(addDays(day, to))) : undefined}
          onCreate={(start) =>
            open({ kind: 'appointment', draft: { start, end: start + 60 * MINUTE_MS } })
          }
        />
      )}
      {phone && view === 'month' && (
        <>
          <MonthDays
            days={span}
            chosen={day}
            agenda={groups}
            tasks={tasks}
            now={now}
            onDay={onFocus}
            swipe={swipeSteps(step)}
          />
          <section aria-labelledby="agenda-chosen" data-agenda-chosen>
            <div className={gridCss.DayHead}>
              <h2 id="agenda-chosen" className={gridCss.DayName} aria-live="polite">
                {dayLabel(t, i18n.language, day, now)}
              </h2>
              <button type="button" className={textButton} onClick={() => openDay(day)}>
                {t('Day.see_day')}
              </button>
            </div>
            {chosen.length + chosenTasks.length === 0 && (
              <p className={css.Nothing}>{t('Day.tomorrow_nothing')}</p>
            )}
            <DayItems
              events={chosen}
              tasks={chosenTasks}
              now={now}
              showService={connected.length > 1}
              onKeep={keep}
            />
          </section>
        </>
      )}
      {!phone && view === 'month' && (
        <MonthGrid
          days={span}
          month={day}
          agenda={groups}
          tasks={tasks}
          now={now}
          onDay={openDay}
        />
      )}
      {view === 'list' && listed.length > 0 && listed[0].day !== today && (
        <section aria-labelledby={`agenda-${today}`}>
          <h2 id={`agenda-${today}`} className={listCss.GroupTitle}>
            {t('Tasks.today')}
          </h2>
          <p className={css.Nothing}>{t('Calendar.nothing_today')}</p>
        </section>
      )}
      {listed.map((each) => (
        <section key={each.day} aria-labelledby={`agenda-${each.day}`}>
          <h2 id={`agenda-${each.day}`} className={listCss.GroupTitle}>
            {dayLabel(t, i18n.language, each.day, now)}
          </h2>
          <DayItems
            events={each.events}
            tasks={each.tasks}
            now={now}
            showService={connected.length > 1}
            onKeep={keep}
          />
        </section>
      ))}
      {view === 'list' &&
        listed.length === 0 &&
        !unconnected &&
        !failed &&
        !(loading && !answer) &&
        tasksLoading === 0 && (
          <EmptyState
            compact
            icon={Icons.Calendar}
            title={t('Day.agenda.none_title')}
            text={t('Day.agenda.none_text')}
          />
        )}
      {view === 'list' && loading && !answer && <SkeletonRows count={2} avatar="person" />}
      {view === 'list' && unconnected && (
        <EmptyState
          compact
          icon={Icons.Calendar}
          title={t('Calendar.start_title')}
          text={t('Calendar.start_text')}
          action={{ label: t('Calendar.start_action'), onClick: manage }}
        />
      )}
      {view === 'list' && count === SHORT_AGENDA && (
        <div className={css.More}>
          <button
            type="button"
            className={textButton}
            aria-disabled={loading || undefined}
            onClick={() => setCount(LONG_AGENDA)}
          >
            {t('Calendar.more_days')}
          </button>
        </div>
      )}
      <ConnectCalendars
        open={managing}
        calendars={calendars}
        onClose={() => onManage(false)}
        onChanged={reload}
      />
      <AskAgenda
        open={asking}
        agents={agents}
        days={agendaDays(first, last)}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

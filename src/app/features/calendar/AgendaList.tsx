import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { EmptyState, Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import * as listCss from '../tasks/MyTaskList.css';
import type { CalendarDate } from '../tasks/taskContent';
import { addDays, calendarDay } from '../tasks/taskDates';
import { dayLabel } from '../tasks/taskWords';
import { AskAgenda } from './AskAgenda';
import {
  agendaDays,
  daysIn,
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
import { EventDetails } from './EventDetails';
import { eventTitle, formatTime } from './eventWords';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';
import { useAgenda, useAgendaAgents, useCalendarApi } from './useCalendars';
import * as css from './Agenda.css';
import * as gridCss from './CalendarGrid.css';

const MINUTE_MS = 60_000;

/** The time, which moves what is marked as going on. */
const useNow = (): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

type EventRowProps = { item: EventOnDay; now: number; showService: boolean };
function EventRow({ item, now, showService }: EventRowProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { event, from, to } = item;
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const current = isNow(event, now);
  const facts = [
    event.place,
    event.tentative && t('Calendar.tentative'),
    event.free && t('Calendar.free'),
    showService && SERVICE_NAMES[event.service],
  ].filter((fact): fact is string => !!fact);

  return (
    <li
      className={classNames(css.Event, isOver(event, now) && css.EventOver)}
      data-agenda-event={event.service}
    >
      <span className={css.Time}>
        {from === undefined && to === undefined && <span>{t('Calendar.all_day')}</span>}
        {from !== undefined && <span>{time(from)}</span>}
        {to !== undefined && (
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
    </li>
  );
}

type AgendaListProps = {
  /** Opened from the page's header. */
  managing: boolean;
  onManage: (open: boolean) => void;
};

/** The person's next days, from every calendar they connected. */
export function AgendaList({ managing, onManage }: AgendaListProps) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const today = calendarDay(now);
  const [view, setView] = useSetting(settingsAtom, 'agendaView');
  const [focus, setFocus] = useState<CalendarDate>();
  const [count, setCount] = useState(SHORT_AGENDA);
  const [opened, setOpened] = useState<CalendarEvent>();
  const day = focus ?? today;
  const [first, last] =
    view === 'list'
      ? [today, addDays(today, count - 1)]
      : viewSpan(view, day, dayjs().startOf('week').day());
  const { answer, calendars, loading, failed, reload } = useAgenda(first, last);
  const available = !!useCalendarApi();
  const agents = useAgendaAgents();
  const [asking, setAsking] = useState(false);
  const groups = useMemo(
    () => groupByDay(answer?.events ?? [], { first, last }),
    [answer, first, last]
  );
  const span = useMemo(() => daysIn([first, last]), [first, last]);
  const openDay = (picked: CalendarDate) => {
    setFocus(picked);
    setView('day');
  };

  const connected = calendars.filter((calendar) => calendar.connected);
  const ready = connected.some((calendar) => !calendar.sign_in_again);
  const retry = (
    <button type="button" className={textButton} onClick={reload}>
      {t('Tasks.retry')}
    </button>
  );
  const manage = () => onManage(true);

  let content = null;
  if (!available || (answer && calendars.length === 0)) {
    content = (
      <EmptyState
        icon={Icons.Calendar}
        title={t('Calendar.not_offered_title')}
        text={t('Calendar.not_offered_text')}
      />
    );
  } else if (answer && connected.length === 0) {
    content = (
      <EmptyState
        icon={Icons.Calendar}
        title={t('Calendar.start_title')}
        text={t('Calendar.start_text')}
        action={{ label: t('Calendar.start_action'), onClick: manage }}
      />
    );
  } else if (answer) {
    content = (
      <>
        {ready && (
          <AgendaToolbar
            view={view}
            onView={setView}
            focus={day}
            span={[first, last]}
            onStep={(step) => view !== 'list' && setFocus(stepFocus(view, day, step))}
            onToday={() => setFocus(undefined)}
            onAsk={agents.length > 0 ? () => setAsking(true) : undefined}
          />
        )}
        {view === 'list' && agents.length > 0 && ready && (
          <button type="button" className={css.Ask} onClick={() => setAsking(true)}>
            <Icon size="200" src={Icons.Bot} />
            {t('Calendar.ask')}
          </button>
        )}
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
        {answer.unavailable.map((service) => (
          <Notice key={service} action={retry}>
            {t('Calendar.unavailable', { name: SERVICE_NAMES[service] })}
          </Notice>
        ))}
        {answer.more && <Notice role="status">{t('Calendar.more')}</Notice>}
        {ready && (view === 'day' || view === 'week') && (
          <TimeGrid
            days={span}
            agenda={groups}
            now={now}
            ready={!loading}
            onEvent={setOpened}
            onDay={openDay}
          />
        )}
        {ready && view === 'month' && (
          <MonthGrid days={span} month={day} agenda={groups} now={now} onDay={openDay} />
        )}
        {ready &&
          view === 'list' &&
          groups.map(({ day: listed, events }) => (
            <section key={listed} aria-labelledby={`agenda-${listed}`}>
              <h2 id={`agenda-${listed}`} className={listCss.GroupTitle}>
                {dayLabel(t, i18n.language, listed, now)}
              </h2>
              {events.length === 0 ? (
                <p className={css.Nothing}>{t('Calendar.nothing_today')}</p>
              ) : (
                <ul className={css.Events}>
                  {events.map((item) => (
                    <EventRow
                      key={`${item.event.service} ${item.event.start} ${item.event.title}`}
                      item={item}
                      now={now}
                      showService={connected.length > 1}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        {ready &&
          view === 'list' &&
          groups.length === 1 &&
          groups[0].events.length === 0 &&
          !answer.more && <p className={css.Nothing}>{t('Calendar.nothing_else')}</p>}
        {ready && view === 'list' && count === SHORT_AGENDA && (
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
      </>
    );
  }

  return (
    <div
      className={ready && view !== 'list' ? gridCss.Fill : listCss.List}
      aria-busy={loading}
      data-agenda={view}
    >
      {failed && <Notice action={retry}>{t('Calendar.failed')}</Notice>}
      {loading && !answer && <SkeletonRows count={4} avatar="person" />}
      {content}
      <ConnectCalendars
        open={managing}
        calendars={calendars}
        onClose={() => onManage(false)}
        onChanged={reload}
      />
      <EventDetails event={opened} onClose={() => setOpened(undefined)} />
      <AskAgenda
        open={asking}
        agents={agents}
        days={agendaDays(first, last)}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

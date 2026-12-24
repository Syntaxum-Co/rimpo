import React, { useEffect, useMemo, useRef } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc, toRem } from 'folds';
import { useTranslation } from 'react-i18next';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import { AgendaDay, eventKey, isOver, placeEvents } from './agendaDays';
import type { CalendarEvent } from './calendarApi';
import { eventIcon, eventTitle, eventWhen, formatTime } from './eventWords';
import type { SwipeHandlers } from './swipe';
import * as css from './CalendarGrid.css';

const px = (minutes: number) => toRem((minutes / 60) * css.HOUR_PX);
const HOURS = Array.from({ length: 23 }, (_, index) => index + 1);
/** What a day opens with when nothing else says where to start. */
const MORNING = 8 * 60;

type TimeGridProps = {
  days: CalendarDate[];
  agenda: AgendaDay[];
  now: number;
  /** The events are there, so the hours to start with are known. */
  ready: boolean;
  onEvent: (event: CalendarEvent) => void;
  /** Opens one of several days. */
  onDay?: (day: CalendarDate) => void;
  /** How many tasks are due each day. */
  tasks?: ReadonlyMap<CalendarDate, number>;
  onTasks?: () => void;
  /** An empty place was chosen, at a time in ms. */
  onCreate?: (start: number) => void;
  swipe?: SwipeHandlers;
};
/** An empty place takes the half hour it is in. */
const CREATE_STEP = 30;

/** The hours of one day, or of the seven of a week side by side. */
export function TimeGrid({
  days,
  agenda,
  now,
  ready,
  onEvent,
  onDay,
  tasks,
  onTasks,
  onCreate,
  swipe,
}: TimeGridProps) {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const scroll = useRef<HTMLDivElement>(null);
  const today = calendarDay(now);
  const nowMinute = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const week = days.length > 1;
  // The phone's week shows about three days, and the others beside them.
  const wide = phone && week;
  const columns = useMemo(
    () =>
      days.map((day) => ({
        day,
        ...placeEvents(agenda.find((each) => each.day === day)?.events ?? []),
      })),
    [days, agenda]
  );
  const anyWhole = columns.some(({ day, whole }) => whole.length > 0 || !!tasks?.get(day));

  // Starts an hour before now, or before the first event of other days.
  const firstEvent = Math.min(
    MORNING,
    ...columns.flatMap(({ placed }) => placed.map((e) => e.top))
  );
  const start = days.includes(today) ? nowMinute : firstEvent;
  const startAt = useRef(start);
  startAt.current = start;
  const todayAt = useRef(0);
  todayAt.current = days.indexOf(today);
  const shown = days[0];
  useEffect(() => {
    const element = scroll.current;
    if (!ready || !element) return;
    const pixels = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    element.scrollTop = Math.max(0, (startAt.current / 60 - 1) * css.HOUR_PX * pixels);
    // Today is the first day in view, or the week's own first.
    const column = element.querySelector<HTMLElement>('[data-agenda-column]');
    element.scrollLeft = Math.max(0, todayAt.current) * (column?.offsetWidth ?? 0);
  }, [shown, week, ready]);

  const block = (event: CalendarEvent) =>
    classNames(
      css.Block,
      event.free && css.BlockFree,
      event.tentative && css.BlockTentative,
      isOver(event, now) && css.BlockOver
    );
  const label = (event: CalendarEvent) =>
    [eventTitle(t, event), eventWhen(t, language, hour24Clock, event, now), event.place]
      .filter(Boolean)
      .join(', ');
  const template = {
    gridTemplateColumns: `${css.GUTTER} repeat(${days.length}, minmax(0, 1fr))`,
    ...(wide && { minWidth: `calc(${css.GUTTER} + ${days.length} * ${css.DAY_WIDTH})` }),
  };

  return (
    // A region that scrolls has to be reachable with the keyboard.
    <div
      className={classNames(css.Hours, phone && css.HoursPhone)}
      ref={scroll}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      role="group"
      data-agenda-hours
      {...swipe}
    >
      <div className={css.Heads} style={template}>
        {week && <span className={css.Corner} />}
        {week &&
          days.map((day) => {
            const date = dayStartOf(day);
            return (
              <button
                key={day}
                type="button"
                className={classNames(css.Head, css.HeadButton)}
                aria-label={new Intl.DateTimeFormat(language, { dateStyle: 'full' }).format(date)}
                aria-current={day === today ? 'date' : undefined}
                onClick={() => onDay?.(day)}
              >
                <span className={css.HeadName}>
                  {new Intl.DateTimeFormat(language, { weekday: 'short' }).format(date)}
                </span>
                <span className={classNames(css.DayNumber, day === today && css.DayNumberToday)}>
                  {new Date(date).getDate()}
                </span>
              </button>
            );
          })}
        {anyWhole && (
          <span className={classNames(css.WholeName, css.Corner)}>{t('Calendar.all_day')}</span>
        )}
        {anyWhole &&
          columns.map(({ day, whole }) => (
            <div key={day} className={css.Whole}>
              {whole.map(({ event }) => (
                <button
                  key={eventKey(event)}
                  type="button"
                  className={classNames(block(event), css.BlockWhole)}
                  aria-label={label(event)}
                  onClick={() => onEvent(event)}
                  data-agenda-event={event.own?.kind ?? event.service}
                >
                  <span className={classNames(css.BlockTitle, css.OneLine)}>
                    {eventTitle(t, event)}
                  </span>
                </button>
              ))}
              {!!tasks?.get(day) && (
                <button
                  type="button"
                  className={classNames(css.Block, css.BlockTasks, css.BlockWhole)}
                  aria-label={t('Day.agenda.tasks', { count: tasks.get(day) })}
                  onClick={onTasks}
                  data-agenda-tasks={day}
                >
                  <span className={classNames(css.BlockTitle, css.OneLine)}>
                    {t('Day.agenda.tasks', { count: tasks.get(day) })}
                  </span>
                </button>
              )}
            </div>
          ))}
      </div>
      <div className={css.Columns} style={template}>
        <div className={classNames(css.HourNames, css.Corner)} aria-hidden>
          {HOURS.map((hour) => (
            <span key={hour} className={css.HourName} style={{ top: px(hour * 60) }}>
              {hour24Clock
                ? `${hour}`.padStart(2, '0')
                : new Intl.DateTimeFormat(language, { hour: 'numeric', hourCycle: 'h12' }).format(
                    new Date(2026, 0, 1, hour)
                  )}
            </span>
          ))}
        </div>
        {columns.map(({ day, placed }) => (
          // The keyboard creates an appointment from the page's own button.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div
            key={day}
            className={classNames(css.Column, onCreate && css.ColumnOpen)}
            data-agenda-column={day}
            onClick={(evt) => {
              if (!onCreate || evt.target !== evt.currentTarget) return;
              const { top, height } = evt.currentTarget.getBoundingClientRect();
              const minute = ((evt.clientY - top) / height) * 24 * 60;
              const at = new Date(dayStartOf(day));
              at.setHours(0, Math.floor(minute / CREATE_STEP) * CREATE_STEP);
              onCreate(at.getTime());
            }}
          >
            {placed.map(({ item: { event, from }, top, height, lane, lanes }) => (
              <button
                key={eventKey(event)}
                type="button"
                className={classNames(block(event), css.BlockPlaced)}
                style={{
                  top: px(top),
                  height: px(height),
                  left: `${(lane / lanes) * 100}%`,
                  width: `${100 / lanes}%`,
                }}
                aria-label={label(event)}
                onClick={() => onEvent(event)}
                data-agenda-event={event.own?.kind ?? event.service}
              >
                <span
                  className={classNames(
                    css.BlockTitle,
                    (height < 60 || (wide && lanes > 1)) && css.OneLine
                  )}
                >
                  {!week && eventIcon(event) && (
                    <Icon className={css.BlockIcon} size="50" src={eventIcon(event) as IconSrc} />
                  )}
                  {eventTitle(t, event)}
                </span>
                {height >= 60 && !week && (
                  <span>
                    {[from !== undefined && formatTime(from, language, hour24Clock), event.place]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </button>
            ))}
            {day === today && (
              <span className={css.NowLine} style={{ top: px(nowMinute) }} data-agenda-now />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

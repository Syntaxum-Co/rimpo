import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import type { AgendaDay } from './agendaDays';
import { eventTitle } from './eventWords';
import * as css from './CalendarGrid.css';

const MAX_CHIPS = 3;
const MAX_DOTS = 4;

type MonthGridProps = {
  days: CalendarDate[];
  /** Any day of the month. */
  month: CalendarDate;
  agenda: AgendaDay[];
  now: number;
  onDay: (day: CalendarDate) => void;
};

/** A month in whole weeks. A day opens with all it has. */
export function MonthGrid({ days, month, agenda, now, onDay }: MonthGridProps) {
  const { t, i18n } = useTranslation();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const today = calendarDay(now);
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'short' });
  const full = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' });

  return (
    <div className={css.Month} data-agenda-month>
      <div className={css.Weekdays} aria-hidden>
        {days.slice(0, 7).map((day) => (
          <span key={day}>{weekday.format(dayStartOf(day))}</span>
        ))}
      </div>
      <div className={css.Weeks}>
        {days.map((day) => {
          const events = agenda.find((each) => each.day === day)?.events ?? [];
          const other = day.slice(0, 7) !== month.slice(0, 7);
          // The line that says how many more takes the place of one.
          const chips = events.length > MAX_CHIPS ? MAX_CHIPS - 1 : MAX_CHIPS;
          const name = full.format(dayStartOf(day));
          return (
            <button
              key={day}
              type="button"
              className={classNames(css.Cell, other && css.CellOther)}
              aria-label={
                events.length > 0
                  ? `${name}, ${t('Calendar.events', { count: events.length })}`
                  : name
              }
              aria-current={day === today ? 'date' : undefined}
              onClick={() => onDay(day)}
              data-agenda-day={day}
            >
              <span className={css.CellDay}>
                <span
                  className={classNames(
                    css.DayNumber,
                    other && css.NumberOther,
                    day === today && css.DayNumberToday
                  )}
                >
                  {Number(day.slice(8))}
                </span>
              </span>
              {phone && events.length > 0 && (
                <span className={css.Dots}>
                  {events.slice(0, MAX_DOTS).map(({ event }) => (
                    <span
                      key={`${event.service} ${event.start} ${event.title}`}
                      className={classNames(css.Dot, event.free && css.DotFree)}
                    />
                  ))}
                </span>
              )}
              {!phone &&
                events.slice(0, chips).map(({ event }) => (
                  <span
                    key={`${event.service} ${event.start} ${event.title}`}
                    className={classNames(css.Chip, event.free && css.ChipFree)}
                  >
                    {eventTitle(t, event)}
                  </span>
                ))}
              {!phone && events.length > chips && (
                <span className={css.Hidden}>
                  {t('Calendar.hidden', { count: events.length - chips })}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

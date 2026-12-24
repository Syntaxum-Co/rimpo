import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import { AgendaDay, eventKey } from './agendaDays';
import { eventTitle } from './eventWords';
import * as css from './CalendarGrid.css';

const MAX_CHIPS = 3;

type MonthGridProps = {
  days: CalendarDate[];
  /** Any day of the month. */
  month: CalendarDate;
  agenda: AgendaDay[];
  /** How many tasks are due each day. */
  tasks: ReadonlyMap<CalendarDate, number>;
  now: number;
  onDay: (day: CalendarDate) => void;
};

/** The desktop's month in whole weeks. A day opens with all it has. */
export function MonthGrid({ days, month, agenda, tasks, now, onDay }: MonthGridProps) {
  const { t, i18n } = useTranslation();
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
          const due = tasks.get(day) ?? 0;
          const room = due > 0 ? MAX_CHIPS - 1 : MAX_CHIPS;
          // The line that says how many more takes the place of one.
          const chips = events.length > room ? room - 1 : room;
          const name = [
            full.format(dayStartOf(day)),
            events.length > 0 && t('Calendar.events', { count: events.length }),
            due > 0 && t('Day.agenda.tasks', { count: due }),
          ].filter(Boolean);
          return (
            <button
              key={day}
              type="button"
              className={classNames(css.Cell, other && css.CellOther)}
              aria-label={name.join(', ')}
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
              {events.slice(0, chips).map(({ event }) => (
                <span
                  key={eventKey(event)}
                  className={classNames(css.Chip, event.free && css.ChipFree)}
                >
                  {eventTitle(t, event)}
                </span>
              ))}
              {events.length > chips && (
                <span className={css.Hidden}>
                  {t('Calendar.hidden', { count: events.length - chips })}
                </span>
              )}
              {due > 0 && (
                <span className={classNames(css.Chip, css.ChipFree)}>
                  {t('Day.agenda.tasks', { count: due })}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

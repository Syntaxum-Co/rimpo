import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import { AgendaDay, eventKey } from './agendaDays';
import type { SwipeHandlers } from './swipe';
import * as css from './CalendarGrid.css';

const MAX_DOTS = 3;

type MonthDaysProps = {
  days: CalendarDate[];
  /** The day whose things are under the month. */
  chosen: CalendarDate;
  agenda: AgendaDay[];
  tasks: ReadonlyMap<CalendarDate, number>;
  now: number;
  onDay: (day: CalendarDate) => void;
  swipe: SwipeHandlers;
};

/** The phone's month: small enough to leave room for what the chosen day has. */
export function MonthDays({ days, chosen, agenda, tasks, now, onDay, swipe }: MonthDaysProps) {
  const { t, i18n } = useTranslation();
  const today = calendarDay(now);
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'short' });
  const full = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' });
  return (
    <div className={css.MonthDays} data-agenda-month {...swipe}>
      {days.slice(0, 7).map((day) => (
        <span key={day} className={css.MonthWeekday} aria-hidden>
          {weekday.format(dayStartOf(day))}
        </span>
      ))}
      {days.map((day) => {
        const events = agenda.find((each) => each.day === day)?.events ?? [];
        const due = tasks.get(day) ?? 0;
        const name = [
          full.format(dayStartOf(day)),
          events.length > 0 && t('Calendar.events', { count: events.length }),
          due > 0 && t('Day.agenda.tasks', { count: due }),
        ].filter(Boolean);
        return (
          <button
            key={day}
            type="button"
            className={css.MonthDay}
            aria-label={name.join(', ')}
            aria-pressed={day === chosen}
            aria-current={day === today ? 'date' : undefined}
            data-other={day.slice(0, 7) !== chosen.slice(0, 7)}
            onClick={() => onDay(day)}
            data-agenda-day={day}
          >
            <span className={css.MonthNumber}>{Number(day.slice(8))}</span>
            <span className={css.Dots}>
              {events.slice(0, MAX_DOTS).map(({ event }) => (
                <span
                  key={eventKey(event)}
                  className={classNames(css.Dot, event.free && css.DotFree)}
                />
              ))}
              {due > 0 && <span className={css.DotTask} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AgendaDay } from '../calendar/agendaDays';
import type { SwipeHandlers } from '../calendar/swipe';
import type { CalendarDate } from '../tasks/taskContent';
import { dayStartOf } from '../tasks/taskDates';
import * as css from './Day.css';

type WeekStripProps = {
  days: CalendarDate[];
  chosen: CalendarDate;
  today: CalendarDate;
  agenda: AgendaDay[];
  tasks: ReadonlyMap<CalendarDate, number>;
  onDay: (day: CalendarDate) => void;
  swipe: SwipeHandlers;
};

/** The week a day is in, to go to another of its days. A dot marks those with something. */
export function WeekStrip({ days, chosen, today, agenda, tasks, onDay, swipe }: WeekStripProps) {
  const { i18n } = useTranslation();
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'short' });
  const full = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' });
  return (
    <div className={css.Week} data-week-strip {...swipe}>
      {days.map((day) => {
        const events = agenda.find((each) => each.day === day)?.events.length ?? 0;
        return (
          <button
            key={day}
            type="button"
            className={css.WeekDay}
            aria-label={full.format(dayStartOf(day))}
            aria-pressed={day === chosen}
            aria-current={day === today ? 'date' : undefined}
            data-busy={events > 0 || tasks.has(day)}
            onClick={() => onDay(day)}
          >
            <span>{weekday.format(dayStartOf(day))}</span>
            <span className={css.WeekNumber}>{Number(day.slice(8))}</span>
          </button>
        );
      })}
    </div>
  );
}

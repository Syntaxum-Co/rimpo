import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../icons';
import { getDayAgendaPath } from '../../pages/pathUtils';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { daysIn, groupByDay, stepFocus, viewSpan } from '../calendar/agendaDays';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import { useDayEvents, useTaskCounts } from './useDayEvents';
import * as css from './Day.css';

/** A month beside the views. A dot marks the days with something; each opens in the calendar. */
export function MiniMonth({ chosen }: { chosen?: CalendarDate }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const today = calendarDay(useMinuteNow());
  const [month, setMonth] = useState(chosen ?? today);
  // Follows the calendar when it moves to another month.
  useEffect(() => {
    if (chosen) setMonth(chosen);
  }, [chosen]);
  const [first, last] = viewSpan('month', month, dayjs().startOf('week').day());
  const { events } = useDayEvents(first, last);
  const tasks = useTaskCounts();
  const busy = useMemo(
    () =>
      new Set(
        groupByDay(events, { first, last }).flatMap(({ day, events: on }) =>
          on.length > 0 ? day : []
        )
      ),
    [events, first, last]
  );
  const days = daysIn([first, last]);
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'narrow' });
  const full = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' });
  const name = new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' });
  return (
    <section className={css.Mini} aria-label={t('Calendar.title')} data-mini-month>
      <div className={css.MiniHead}>
        <h2 className={css.MiniName} aria-live="polite">
          {name.format(dayStartOf(month))}
        </h2>
        <button
          type="button"
          className={css.MiniButton}
          aria-label={t('DateTimeChoice.previous_month')}
          onClick={() => setMonth(stepFocus('month', month, -1))}
        >
          <Icon size="100" src={Icons.ChevronLeft} />
        </button>
        <button
          type="button"
          className={css.MiniButton}
          aria-label={t('DateTimeChoice.next_month')}
          onClick={() => setMonth(stepFocus('month', month, 1))}
        >
          <Icon size="100" src={Icons.ChevronRight} />
        </button>
      </div>
      <div className={css.MiniGrid}>
        {days.slice(0, 7).map((day) => (
          <span key={day} className={css.MiniWeekday} aria-hidden>
            {weekday.format(dayStartOf(day))}
          </span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            className={classNames(
              css.MiniDay,
              day.slice(0, 7) !== month.slice(0, 7) && css.MiniOther
            )}
            aria-label={full.format(dayStartOf(day))}
            aria-current={day === today ? 'date' : undefined}
            data-chosen={day === chosen}
            data-busy={busy.has(day) || tasks.has(day)}
            onClick={() => navigate(getDayAgendaPath(day))}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
    </section>
  );
}

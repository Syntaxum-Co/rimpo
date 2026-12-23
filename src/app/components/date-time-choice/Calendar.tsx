import React, { useState } from 'react';
import dayjs from 'dayjs';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { addMonths, dayStart, monthCells } from './dateTime';
import * as css from './DateTimeChoice.css';

type CalendarProps = {
  /** A time on the day that is chosen. */
  value?: number;
  /** Called with midnight of a day, `min` or later, in the person's time zone. */
  onPick: (day: Date) => void;
  /** The earliest time allowed; today when left out. */
  min?: number;
  /** The latest time allowed. */
  max?: number;
};

/** A month to pick a day from, in the person's language and with their first day of the week. */
export function Calendar({ value, onPick, min, max = Infinity }: CalendarProps) {
  const { t, i18n } = useTranslation();
  const today = dayStart(Date.now()).getTime();
  const first = min === undefined ? today : dayStart(min).getTime();
  const [month, setMonth] = useState(Math.max(value ?? today, first));
  const selected = value === undefined ? undefined : dayStart(value).getTime();
  const weekStart = dayjs().startOf('week').day();
  const monthStart = addMonths(month, 0);

  return (
    <div>
      <div className={css.Month}>
        <h3 className={css.MonthName} aria-live="polite">
          {new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(month)}
        </h3>
        <button
          type="button"
          className={css.MonthButton}
          aria-label={t('DateTimeChoice.previous_month')}
          disabled={monthStart <= first}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <Icon size="200" src={Icons.ChevronLeft} />
        </button>
        <button
          type="button"
          className={css.MonthButton}
          aria-label={t('DateTimeChoice.next_month')}
          disabled={addMonths(month, 1) > max}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <Icon size="200" src={Icons.ChevronRight} />
        </button>
      </div>
      <div className={css.Grid}>
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} className={css.Weekday} aria-hidden>
            {dayjs()
              .day((weekStart + index) % 7)
              .format('dd')}
          </span>
        ))}
        {monthCells(month, weekStart).map((day, index) =>
          day ? (
            <button
              key={day.getTime()}
              type="button"
              className={css.Day}
              aria-label={new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' }).format(day)}
              aria-pressed={day.getTime() === selected}
              aria-current={day.getTime() === today ? 'date' : undefined}
              disabled={day.getTime() < first || day.getTime() > max}
              onClick={() => onPick(day)}
            >
              {day.getDate()}
            </button>
          ) : (
            // eslint-disable-next-line react/no-array-index-key
            <span key={`blank-${index}`} />
          )
        )}
      </div>
    </div>
  );
}

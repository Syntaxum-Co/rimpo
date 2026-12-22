import React from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import type { CalendarDate } from './taskContent';
import { calendarDay } from './taskDates';
import { dayLabel } from './taskWords';
import * as css from './TaskCard.css';

/** When a task is due. A late one says so in words, with a sign of its own. */
export function DueLabel({ due, done }: { due: CalendarDate; done: boolean }) {
  const { t, i18n } = useTranslation();
  const now = useMinuteNow();
  const late = !done && due < calendarDay(now);
  const day = dayLabel(t, i18n.language, due, now);
  return (
    <span className={`${css.Fact} ${late ? css.Overdue : ''}`} data-overdue={late || undefined}>
      <Icon size="50" src={late ? Icons.Warning : Icons.Calendar} aria-hidden />
      {late ? t('Tasks.overdue_since', { date: day }) : day}
    </span>
  );
}

import React, { KeyboardEvent } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { capitalized, isNarrow } from '../day/dayWords';
import type { CalendarDate } from '../tasks/taskContent';
import { dayStartOf } from '../tasks/taskDates';
import { AGENDA_VIEWS, AgendaView } from './agendaDays';
import * as css from './CalendarGrid.css';

const VIEW_NAMES: Record<AgendaView, string> = {
  list: 'Calendar.view.list',
  day: 'Calendar.view.day',
  week: 'Calendar.view.week',
  month: 'Calendar.view.month',
};

/** What a view shows, by name: a day, the days of a week, or a month. */
const rangeName = (
  view: AgendaView,
  focus: CalendarDate,
  [first, last]: [CalendarDate, CalendarDate],
  language: string,
  byWeek?: boolean
): string => {
  // Over a week whose chosen day is marked, only the month is missing.
  if (view === 'month' || byWeek) {
    const name = new Intl.DateTimeFormat(language, {
      month: isNarrow() ? 'short' : 'long',
      year: 'numeric',
    });
    return name.format(dayStartOf(focus));
  }
  if (view === 'day') {
    return new Intl.DateTimeFormat(language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dayStartOf(focus));
  }
  const year = `${new Date().getFullYear()}`;
  return (
    new Intl.DateTimeFormat(language, {
      day: 'numeric',
      month: 'short',
      ...((first.slice(0, 4) !== year || last.slice(0, 4) !== year) && { year: 'numeric' }),
    }) as Intl.DateTimeFormat & { formatRange: (from: number, to: number) => string }
  ).formatRange(dayStartOf(first), dayStartOf(last));
};

type AgendaToolbarProps = {
  view: AgendaView;
  onView: (view: AgendaView) => void;
  focus: CalendarDate;
  span: [CalendarDate, CalendarDate];
  onStep: (step: 1 | -1) => void;
  onToday: () => void;
  onAsk?: () => void;
  onManage?: () => void;
  /** The arrows go a week at a time, over the days of one. */
  byWeek?: boolean;
};

/** Chooses the view, and which days it shows. The list always starts today. */
export function AgendaToolbar({
  view,
  onView,
  focus,
  span,
  onStep,
  onToday,
  onAsk,
  onManage,
  byWeek,
}: AgendaToolbarProps) {
  const { t, i18n } = useTranslation();

  const onKeyDown = (evt: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[evt.key];
    if (!step) return;
    evt.preventDefault();
    const count = AGENDA_VIEWS.length;
    const next = (AGENDA_VIEWS.indexOf(view) + step + count) % count;
    onView(AGENDA_VIEWS[next]);
    evt.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
  };

  return (
    <div className={css.Toolbar}>
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus */}
      <div
        className={css.Views}
        role="radiogroup"
        aria-label={t('Calendar.views')}
        onKeyDown={onKeyDown}
      >
        {AGENDA_VIEWS.map((each) => (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={each === view}
            tabIndex={each === view ? 0 : -1}
            className={css.View}
            onClick={() => onView(each)}
          >
            {t(VIEW_NAMES[each])}
          </button>
        ))}
      </div>
      {onManage && (
        <button
          type="button"
          className={css.Tool}
          aria-label={t('Calendar.manage')}
          onClick={onManage}
        >
          <Icon size="200" src={Icons.Setting} />
        </button>
      )}
      {view !== 'list' && (
        <div className={css.Range}>
          <h2 className={css.RangeName} aria-live="polite">
            {capitalized(i18n.language, rangeName(view, focus, span, i18n.language, byWeek))}
          </h2>
          {onAsk && (
            <button
              type="button"
              className={css.Tool}
              aria-label={t('Calendar.ask')}
              onClick={onAsk}
            >
              <Icon size="200" src={Icons.Bot} />
            </button>
          )}
          <button type="button" className={classNames(css.Tool, css.TodayTool)} onClick={onToday}>
            {t('Tasks.today')}
          </button>
          <button
            type="button"
            className={css.Tool}
            aria-label={t(byWeek ? 'Day.agenda.previous_week' : 'Calendar.previous')}
            onClick={() => onStep(-1)}
          >
            <Icon size="200" src={Icons.ChevronLeft} />
          </button>
          <button
            type="button"
            className={css.Tool}
            aria-label={t(byWeek ? 'Day.agenda.next_week' : 'Calendar.next')}
            onClick={() => onStep(1)}
          >
            <Icon size="200" src={Icons.ChevronRight} />
          </button>
        </div>
      )}
    </div>
  );
}

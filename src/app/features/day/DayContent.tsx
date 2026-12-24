import React, { useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Icons } from '../../icons';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import type { DayAgendaPathSearchParams } from '../../pages/paths';
import { AgendaList } from '../calendar/AgendaList';
import { useCalendarsOffered } from '../calendar/useCalendars';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, dayStartOf } from '../tasks/taskDates';
import { useDayLayers } from './layerState';
import type { DayView } from './dayViews';
import { NotesView } from './NotesView';
import { SavedView } from './SavedView';
import { TasksView } from './TasksView';
import { TodayView } from './TodayView';
import * as css from './Day.css';

const HOUR_MS = 60 * 60_000;

/** The day in the address, if it is one. */
export const useDayFocus = (): [CalendarDate | undefined, (day?: CalendarDate) => void] => {
  const [params, setParams] = useSearchParams();
  const on = params.get('on' satisfies keyof DayAgendaPathSearchParams);
  const valid = !!on && /^\d{4}-\d{2}-\d{2}$/.test(on) && calendarDay(dayStartOf(on)) === on;
  const focusOn = (day?: CalendarDate) =>
    setParams(
      (before) => {
        const next = new URLSearchParams(before);
        if (day) next.set('on', day);
        else next.delete('on');
        return next;
      },
      { replace: true }
    );
  return [valid ? on : undefined, focusOn];
};

/** The next full hour, on the day being looked at. */
export const hourOn = (day: CalendarDate | undefined): number => {
  const next = Math.ceil(Date.now() / HOUR_MS) * HOUR_MS;
  if (!day || day === calendarDay(Date.now())) return next;
  return new Date(dayStartOf(day)).setHours(9);
};

function DayAgenda() {
  const { t } = useTranslation();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const offered = useCalendarsOffered();
  const [managing, setManaging] = useState(false);
  const [focus, setFocus] = useDayFocus();
  const { open } = useDayLayers();
  return (
    <>
      {!phone && (
        <header className={css.Header}>
          <h1 className={css.HeaderTitle}>{t('Calendar.title')}</h1>
          {offered && (
            <button
              type="button"
              className={classNames(css.Button, css.ButtonPlain)}
              onClick={() => setManaging(true)}
            >
              {t('Calendar.manage')}
            </button>
          )}
          <button
            type="button"
            className={classNames(css.Button, css.ButtonMain)}
            onClick={() => {
              const start = hourOn(focus);
              open({ kind: 'appointment', draft: { start, end: start + HOUR_MS } });
            }}
          >
            <Icon size="200" src={Icons.Plus} />
            {t('Day.appointment.new')}
          </button>
        </header>
      )}
      <div className={css.AgendaArea}>
        <AgendaList
          managing={managing}
          onManage={setManaging}
          offered={phone && offered}
          focus={focus}
          onFocus={setFocus}
        />
      </div>
    </>
  );
}

function Titled({ title, children }: { title: string; children: React.ReactNode }) {
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  return (
    <>
      {!phone && (
        <header className={css.Header}>
          <h1 className={css.HeaderTitle}>{title}</h1>
        </header>
      )}
      {children}
    </>
  );
}

/** One of the views of My day. */
export function DayContent({ view, noteId }: { view: DayView; noteId?: string }) {
  const { t } = useTranslation();
  if (view === 'tasks') {
    return (
      <Titled title={t('Tasks.tab')}>
        <TasksView />
      </Titled>
    );
  }
  if (view === 'agenda') return <DayAgenda />;
  if (view === 'notes') return <NotesView noteId={noteId} />;
  if (view === 'saved') {
    return (
      <Titled title={t('Room.header.saved')}>
        <SavedView />
      </Titled>
    );
  }
  return <TodayView />;
}

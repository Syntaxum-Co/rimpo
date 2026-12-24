import React, { CSSProperties, useEffect, useRef } from 'react';
import classNames from 'classnames';
import { color } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icons } from '../../../../icons';
import { DayContent, hourOn, useDayFocus } from '../../../../features/day/DayContent';
import { DayLayers } from '../../../../features/day/DayLayers';
import { useDayLayers } from '../../../../features/day/layerState';
import { DayToast } from '../../../../features/day/DayToast';
import { DAY_VIEWS, dayPlace } from '../../../../features/day/dayViews';
import { dayTitle, isNarrow } from '../../../../features/day/dayWords';
import { calendarDay } from '../../../../features/tasks/taskDates';
import * as dayCss from '../../../../features/day/Day.css';
import { getDayNotePath, getHomeSearchPath } from '../../../pathUtils';
import { LargeHeader, TopAppBarAction } from '../chrome';
import { NAV_DOCK_SPACE } from '../chrome/chrome.css';
import { TabHeaderActions } from '../conversations/TabHeaderMarks';
import { useConnectionLabel } from '../hooks/useConnectionStatus';
import { useMinuteNow } from '../hooks/useMinuteNow';
import { useShellFab } from '../shellFab';

const HOUR_MS = 60 * 60_000;

/** Goes on with the entry's own state, which says what back does from a tab. */
function DayTabs({ current }: { current: string }) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    row.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current]);
  return (
    <nav ref={row} className={dayCss.Tabs} aria-label={t('Day.views')}>
      {DAY_VIEWS.map(({ view, path, label, short }) => (
        <Link
          key={view}
          to={path}
          replace
          state={state}
          className={dayCss.Tab}
          aria-current={view === current ? 'page' : undefined}
          data-day-view={view}
        >
          {t(short ?? label)}
        </Link>
      ))}
    </nav>
  );
}

/** The My day tab, and a note on its own screen over it. */
export function DayScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const connection = useConnectionLabel();
  const today = calendarDay(useMinuteNow());
  const { view, noteId } = dayPlace(useLocation().pathname);
  const { open } = useDayLayers();
  const [focus] = useDayFocus();

  const create = () => {
    if (view === 'notes') navigate(getDayNotePath('new'));
    else if (view === 'tasks') open({ kind: 'new_task' });
    else if (view === 'agenda') {
      const start = hourOn(focus);
      open({ kind: 'appointment', draft: { start, end: start + HOUR_MS } });
    } else open({ kind: 'create' });
  };
  const names = {
    today: 'Day.create.title',
    tasks: 'Day.tasks.new',
    agenda: 'Day.appointment.new',
    notes: 'Day.notes.new',
  };
  const root = !noteId;
  useShellFab(
    root && view !== 'saved'
      ? { icon: Icons.Plus, label: t(names[view]), onClick: create }
      : undefined
  );

  const space = {
    // The shell gives the system's bars this color on every screen over a tab.
    ...(!root && { backgroundColor: color.Surface.Container }),
    '--day-end': root ? NAV_DOCK_SPACE : '0px',
    '--day-toast': root
      ? `calc(${NAV_DOCK_SPACE} - 1.5rem)`
      : 'calc(4.5rem + max(var(--rimpo-inset-ime, 0px), var(--phone-bottom)))',
  } as CSSProperties;
  return (
    <div className={classNames(dayCss.Phone, dayCss.Fill)} style={space} data-day={view}>
      {root && (
        <>
          <LargeHeader
            title={t('Phone.tabs.day')}
            subtitle={dayTitle(i18n.language, today, isNarrow() ? 'short' : 'long')}
            status={connection}
            trailing={
              <>
                <TopAppBarAction
                  icon={Icons.Search}
                  label={t('Phone.conversations.search')}
                  onClick={() => navigate(getHomeSearchPath())}
                />
                <TabHeaderActions />
              </>
            }
          />
          <DayTabs current={view} />
        </>
      )}
      <DayContent view={view} noteId={noteId} />
      <DayToast />
      <DayLayers />
    </div>
  );
}

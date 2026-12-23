import React from 'react';
import { Box, Icon, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Page, PageNav, PageNavContent, PageNavHeader, PageRoot } from '../../components/page';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { calendarDay } from '../tasks/taskDates';
import { useMyTasks } from '../tasks/useMyTasks';
import { DayContent, useDayFocus } from './DayContent';
import { DayLayers } from './DayLayers';
import { DayToast } from './DayToast';
import { DAY_VIEWS, dayPlace, DayView } from './dayViews';
import { MiniMonth } from './MiniMonth';
import * as css from './Day.css';

function DayNav({ view }: { view: DayView }) {
  const { t } = useTranslation();
  const today = calendarDay(useMinuteNow());
  const [focus] = useDayFocus();
  const { groups } = useMyTasks();
  const due = groups
    .filter(({ group }) => group === 'overdue' || group === 'today')
    .reduce((sum, { tasks }) => sum + tasks.length, 0);
  return (
    <PageNav workspace>
      <PageNavHeader>
        <Box grow="Yes">
          <Text as="h2" size="H4" truncate>
            {t('Phone.tabs.day')}
          </Text>
        </Box>
      </PageNavHeader>
      <PageNavContent>
        <nav className={css.Views} aria-label={t('Day.views')}>
          {DAY_VIEWS.map(({ view: each, path, icon, label }) => (
            <Link
              key={each}
              to={path}
              className={css.View}
              aria-current={each === view ? 'page' : undefined}
              data-day-view={each}
            >
              <Icon size="200" src={icon} filled={each === view} />
              <span className={css.ViewName}>{t(label)}</span>
              {each === 'tasks' && due > 0 && (
                <span className={css.ViewCount} title={t('Day.tasks_due', { count: due })}>
                  {due}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <MiniMonth chosen={view === 'agenda' ? focus ?? today : undefined} />
      </PageNavContent>
    </PageNav>
  );
}

/** Desktop: the person's day, tasks, calendar, notes and saved messages. */
export function MyDay() {
  const { view, noteId } = dayPlace(useLocation().pathname);
  return (
    <PageRoot workspace nav={<DayNav view={view} />}>
      <Page>
        <div className={css.Fill} data-day={view}>
          <DayContent view={view} noteId={noteId} />
          <DayToast />
        </div>
      </Page>
      <DayLayers />
    </PageRoot>
  );
}

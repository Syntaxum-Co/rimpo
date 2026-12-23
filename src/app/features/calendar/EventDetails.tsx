import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import * as readingCss from '../agents/reading/Reading.css';
import { RowIcon } from '../tasks/TaskForm';
import * as taskCss from '../tasks/TaskForm.css';
import { CalendarEvent, SERVICE_NAMES } from './calendarApi';
import { eventIcon, eventTitle, eventWhen } from './eventWords';
import * as css from './Agenda.css';

/** All that is known of an event: a grid has no room for it. */
export function EventDetails({ event }: { event: CalendarEvent }) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const facts = [
    {
      icon: Icons.RecentClock,
      text: eventWhen(t, i18n.language, hour24Clock, event, Date.now()),
      note: [event.tentative && t('Calendar.tentative'), event.free && t('Calendar.free')]
        .filter(Boolean)
        .join(' · '),
    },
    ...(event.place ? [{ icon: eventIcon(event) ?? Icons.Pin, text: event.place, note: '' }] : []),
    ...(event.service
      ? [{ icon: Icons.Calendar, text: SERVICE_NAMES[event.service], note: '' }]
      : []),
  ];
  return (
    <>
      <p className={css.Quote} dir="auto">
        {eventTitle(t, event)}
      </p>
      <div className={css.Details}>
        {facts.map(({ icon, text, note }) => (
          <div key={text} className={readingCss.Fact}>
            <RowIcon src={icon} />
            <span className={taskCss.RowText}>
              <span className={taskCss.RowName} dir="auto">
                {text}
              </span>
              {note && <span className={taskCss.RowNote}>{note}</span>}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import * as readingCss from '../agents/reading/Reading.css';
import { RowIcon } from '../tasks/TaskForm';
import * as taskCss from '../tasks/TaskForm.css';
import { CalendarEvent, SERVICE_NAMES } from './calendarApi';
import { CalendarLayer } from './CalendarLayer';
import { eventTitle, eventWhen } from './eventWords';
import * as css from './Agenda.css';

type EventDetailsProps = { event?: CalendarEvent; onClose: () => void };

/** All that is known of an event: a grid has no room for it. */
export function EventDetails({ event, onClose }: EventDetailsProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  // Keeps the words while the sheet slides out.
  const [shown, setShown] = useState(event);
  useEffect(() => {
    if (event) setShown(event);
  }, [event]);
  const current = event ?? shown;
  if (!current) return null;
  const facts = [
    {
      icon: Icons.RecentClock,
      text: eventWhen(t, i18n.language, hour24Clock, current, Date.now()),
      note: [current.tentative && t('Calendar.tentative'), current.free && t('Calendar.free')]
        .filter(Boolean)
        .join(' · '),
    },
    ...(current.place ? [{ icon: Icons.Pin, text: current.place, note: '' }] : []),
    { icon: Icons.Calendar, text: SERVICE_NAMES[current.service], note: '' },
  ];
  return (
    <CalendarLayer open={!!event} title={t('Calendar.event')} onClose={onClose}>
      <p className={css.Quote} dir="auto">
        {eventTitle(t, current)}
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
    </CalendarLayer>
  );
}

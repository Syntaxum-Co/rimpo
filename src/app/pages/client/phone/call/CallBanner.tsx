import React from 'react';
import { Room } from 'matrix-js-sdk';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { CallFaces } from './CallFaces';
import { callPeople, RoomCall } from './useRoomCall';
import * as css from './call.css';

/** Under the room's bar while a call runs there and the user is not in it: who, and Join. */
export function CallBanner({ room, call }: { room: Room; call: RoomCall }) {
  const { t } = useTranslation();
  const people = callPeople(call.members);
  if (people.length === 0 || call.here) return null;
  return (
    <div className={css.banner} role="status" data-call-banner>
      <CallFaces room={room} people={people} />
      <span className={css.bannerText}>
        <span className={css.bannerTitle}>{t('Phone.call.in_progress')}</span>
        <span className={css.bannerSub}>{t('Phone.call.people', { count: people.length })}</span>
      </span>
      <button
        type="button"
        className={css.pillButton}
        disabled={!call.canCall || !!call.elsewhere}
        onClick={() => call.start(false)}
      >
        <Icon size="100" src={Icons.Phone} filled />
        {t('Phone.call.join')}
      </button>
    </div>
  );
}

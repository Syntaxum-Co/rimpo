import React from 'react';
import { Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { schedulingSupportAtom } from './scheduledState';

const STATE_KEYS = {
  on: 'Room.schedule.state_on',
  off: 'Room.schedule.state_off',
  too_short: 'Room.schedule.state_off',
  unknown: 'Room.schedule.state_unknown',
  checking: 'Room.schedule.state_checking',
} as const;

/** The state in a few words, for a settings row. */
export const schedulingStateKey = (state: keyof typeof STATE_KEYS): string => STATE_KEYS[state];

/** In the composer's menu: why scheduling would not work here. Nothing when it would. */
export function SchedulingNote({ room }: { room: Room }) {
  const { t } = useTranslation();
  const { state } = useAtomValue(schedulingSupportAtom);
  if (room.hasEncryptionStateEvent()) return <>{t('Room.schedule.note_encrypted')}</>;
  if (state === 'on' || state === 'checking') return null;
  return <>{t(schedulingStateKey(state))}</>;
}

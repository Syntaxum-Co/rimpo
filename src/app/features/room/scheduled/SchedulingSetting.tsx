import React from 'react';
import { Button, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { SettingTile } from '../../../components/setting-tile';
import { useSchedulingSupport } from './useSchedulingSupport';
import { schedulingStateKey } from './SchedulingStatus';

/** Desktop settings: whether this server schedules messages. Nothing to change here. */
export function SchedulingSetting() {
  const { t } = useTranslation();
  const { support, retry } = useSchedulingSupport(true);

  return (
    <SettingTile
      title={t('Room.schedule.list_title')}
      description={t(
        support.state === 'off' || support.state === 'too_short'
          ? 'Room.schedule.setting_off'
          : 'Room.schedule.setting_hint'
      )}
      after={
        support.state === 'unknown' ? (
          <Button variant="Secondary" fill="Soft" size="300" radii="300" onClick={retry}>
            <Text size="B300">{t('Room.schedule.retry')}</Text>
          </Button>
        ) : (
          <Text size="T300" priority="300" role="status">
            {t(schedulingStateKey(support.state))}
          </Text>
        )
      }
    >
      {support.state === 'unknown' && (
        <Text size="T200" priority="300" role="status">
          {t(schedulingStateKey(support.state))}
        </Text>
      )}
    </SettingTile>
  );
}

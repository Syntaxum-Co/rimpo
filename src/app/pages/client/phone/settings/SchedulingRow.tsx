import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSchedulingSupport } from '../../../../features/room/scheduled/useSchedulingSupport';
import { schedulingStateKey } from '../../../../features/room/scheduled/SchedulingStatus';
import { ListRow } from '../chrome';
import * as formCss from '../chrome/forms.css';

/** Whether this server schedules messages. Only a check that failed can be tapped, to try again. */
export function SchedulingRow() {
  const { t } = useTranslation();
  const { support, retry } = useSchedulingSupport(true);
  const { state } = support;
  const off = state === 'off' || state === 'too_short';

  return (
    <ListRow
      title={<span className={formCss.valueTitle}>{t('Room.schedule.list_title')}</span>}
      subtitle={
        <span className={formCss.valueText} role="status">
          {t(schedulingStateKey(state))}
          {off && `. ${t('Room.schedule.setting_off')}`}
        </span>
      }
      trailing={state === 'unknown' && t('Room.schedule.retry')}
      onClick={state === 'unknown' ? retry : undefined}
    />
  );
}

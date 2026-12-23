import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AgendaList } from '../../../../features/calendar/AgendaList';
import { useCalendarsOffered } from '../../../../features/calendar/useCalendars';
import { Icons } from '../../../../icons';
import { getHomePath } from '../../../pathUtils';
import { FormScreen, TopAppBarAction } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';

/** The person's next days, on their own screen. */
export function AgendaScreen() {
  const { t } = useTranslation();
  const back = usePhoneBack(getHomePath());
  const [managing, setManaging] = useState(false);
  const offered = useCalendarsOffered();
  return (
    <FormScreen
      title={t('Calendar.title')}
      onBack={back}
      actions={
        offered && (
          <TopAppBarAction
            icon={Icons.Setting}
            label={t('Calendar.manage')}
            onClick={() => setManaging(true)}
          />
        )
      }
    >
      <AgendaList managing={managing} onManage={setManaging} />
    </FormScreen>
  );
}

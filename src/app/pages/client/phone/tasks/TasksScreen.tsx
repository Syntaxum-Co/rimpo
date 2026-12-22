import React from 'react';
import { useTranslation } from 'react-i18next';
import { MyTaskList } from '../../../../features/tasks/MyTaskList';
import { getHomePath } from '../../../pathUtils';
import { FormScreen } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';

/** The person's open tasks, on their own screen. */
export function TasksScreen() {
  const { t } = useTranslation();
  const back = usePhoneBack(getHomePath());
  return (
    <FormScreen title={t('Tasks.mine')} onBack={back}>
      <MyTaskList />
    </FormScreen>
  );
}

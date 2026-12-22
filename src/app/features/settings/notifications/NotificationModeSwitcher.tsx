import { IPushRule } from 'matrix-js-sdk';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { NotificationMode, useNotificationActionsMode } from '../../../hooks/useNotificationMode';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { SettingsSelect } from '../SettingsSelect';

type NotificationModeSwitcherProps = {
  /** The rule's name, for screen readers. */
  label: string;
  pushRule: IPushRule;
  onChange: (mode: NotificationMode) => Promise<void>;
};
export function NotificationModeSwitcher({
  label,
  pushRule,
  onChange,
}: NotificationModeSwitcherProps) {
  const { t } = useTranslation();
  const mode = useNotificationActionsMode(pushRule.actions);
  const [state, change] = useAsyncCallback(onChange);

  return (
    <SettingsSelect
      label={label}
      value={mode}
      options={[
        { value: NotificationMode.NotifyLoud, label: t('Phone.settings.mode_loud') },
        { value: NotificationMode.Notify, label: t('Phone.settings.mode_silent') },
        { value: NotificationMode.OFF, label: t('Phone.settings.mode_off') },
      ]}
      onChange={change}
      busy={state.status === AsyncStatus.Loading}
    />
  );
}

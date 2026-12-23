import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text, Switch, Button, color, Spinner } from 'folds';
import { IPusherRequest } from 'matrix-js-sdk';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { useEmailNotifications } from '../../../hooks/useEmailNotifications';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import {
  BACKGROUND_SUMMARIES,
  hasAndroidBackground,
  useAndroidBackground,
} from '../../../plugins/android/background';
import { canKeepRunning } from '../../../plugins/closedWindow';
import { useRunAfterClosing } from './useRunAfterClosing';
import { useSystemNotificationPermission } from './useSystemNotificationPermission';

function EmailNotification() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const [result, refreshResult] = useEmailNotifications();

  const [setState, setEnable] = useAsyncCallback(
    useCallback(
      async (email: string, enable: boolean) => {
        if (enable) {
          await mx.setPusher({
            kind: 'email',
            app_id: 'm.email',
            pushkey: email,
            app_display_name: 'Email Notifications',
            device_display_name: email,
            lang: 'en',
            data: {
              brand: 'rimpo',
            },
            append: true,
          });
          return;
        }
        await mx.setPusher({
          pushkey: email,
          app_id: 'm.email',
          kind: null,
        } as unknown as IPusherRequest);
      },
      [mx]
    )
  );

  const handleChange = (value: boolean) => {
    if (result && result.email) {
      setEnable(result.email, value).then(() => {
        refreshResult();
      });
    }
  };

  return (
    <SettingTile
      title={t('Pages.settings.email_notifications')}
      description={
        <>
          {result && !result.email && t('Pages.settings.email_none')}
          {result &&
            result.email &&
            t('Pages.settings.email_notifications_to', { email: result.email })}
          {result === null && (
            <Text as="span" style={{ color: color.Critical.Main }} size="T200">
              {t('Phone.settings.error_generic')}
            </Text>
          )}
          {result === undefined && t('Pages.settings.email_notifications_hint')}
        </>
      }
      after={
        <>
          {setState.status !== AsyncStatus.Loading &&
            typeof result === 'object' &&
            result?.email && (
              <Switch variant="Primary" value={result.enabled} onChange={handleChange} />
            )}
          {(setState.status === AsyncStatus.Loading || result === undefined) && (
            <Spinner variant="Primary" />
          )}
        </>
      }
    />
  );
}

/** Android tablets, which have the desktop's settings. */
function BackgroundNotifications() {
  const { t } = useTranslation();
  const [background, setBackground] = useSetting(settingsAtom, 'backgroundNotifications');
  const { state, askBattery } = useAndroidBackground();
  const limited = background && !!state && (!state.battery || state.restricted);
  const summary = BACKGROUND_SUMMARIES[state?.state ?? 'connected'];

  return (
    <SequenceCard
      className={SequenceCardStyle}
      variant="SurfaceVariant"
      direction="Column"
      gap="400"
    >
      <SettingTile
        title={t('Phone.background.title')}
        description={background ? t(summary.text) : t('Phone.background.off')}
        after={<Switch variant="Primary" value={background} onChange={setBackground} />}
      />
      {limited && (
        <SettingTile
          title={t('Phone.background.battery')}
          description={t('Phone.background.battery_limited')}
          after={
            <Button size="300" radii="300" onClick={askBattery}>
              <Text size="B300">{t('Phone.background.allow')}</Text>
            </Button>
          }
        />
      )}
    </SequenceCard>
  );
}

function RunAfterClosing() {
  const { title, hint, on, setOn } = useRunAfterClosing();
  return (
    <SequenceCard
      className={SequenceCardStyle}
      variant="SurfaceVariant"
      direction="Column"
      gap="400"
    >
      <SettingTile
        title={title}
        description={hint}
        after={<Switch variant="Primary" value={on} onChange={setOn} />}
      />
    </SequenceCard>
  );
}

export function SystemNotification() {
  const { t } = useTranslation();
  const {
    android,
    permission: notifPermission,
    request: requestNotificationPermission,
  } = useSystemNotificationPermission();
  const [showNotifications, setShowNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [isNotificationSounds, setIsNotificationSounds] = useSetting(
    settingsAtom,
    'isNotificationSounds'
  );

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Phone.settings.this_device')}</Text>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <SettingTile
          title={t('Phone.settings.show_notifications')}
          description={
            notifPermission === 'denied' ? (
              <Text as="span" style={{ color: color.Critical.Main }} size="T200">
                {android
                  ? t('Phone.settings.notifications_blocked_android')
                  : t('Phone.settings.notifications_blocked')}
              </Text>
            ) : (
              <span>{t('Phone.settings.show_notifications_hint')}</span>
            )
          }
          after={
            notifPermission === 'prompt' ? (
              <Button size="300" radii="300" onClick={requestNotificationPermission}>
                <Text size="B300">{t('Pages.settings.allow')}</Text>
              </Button>
            ) : (
              <Switch
                variant="Primary"
                disabled={notifPermission !== 'granted'}
                value={showNotifications}
                onChange={setShowNotifications}
              />
            )
          }
        />
      </SequenceCard>
      {notifPermission === 'granted' && showNotifications && hasAndroidBackground() && (
        <BackgroundNotifications />
      )}
      {canKeepRunning() && <RunAfterClosing />}
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <SettingTile
          title={t('Phone.settings.sound')}
          description={t('Phone.settings.sound_hint')}
          after={
            <Switch
              variant="Primary"
              value={isNotificationSounds}
              onChange={setIsNotificationSounds}
            />
          }
        />
      </SequenceCard>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <EmailNotification />
      </SequenceCard>
    </Box>
  );
}

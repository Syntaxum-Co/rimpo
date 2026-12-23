import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hasAndroidBackground, useAndroidBackground } from '../../plugins/android/background';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import {
  androidNotification,
  androidNotificationBridge,
  androidWords,
} from '../../utils/androidNotifications';
import { afterLayersClose, BottomSheet } from './phone/chrome';
import * as css from './phone/conversations/conversations.css';

const ASKED_KEY = 'rimpo.batteryAsked';

const wasAsked = () => {
  try {
    return !!localStorage.getItem(ASKED_KEY);
  } catch {
    return true;
  }
};

/** Why Android asks what comes next, once: its own question doesn't say what it is for. */
function BatteryQuestion({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { state, askBattery } = useAndroidBackground();
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => {
    setClosing(true);
    afterLayersClose(onClose);
  }, [onClose]);

  return (
    <BottomSheet
      open={!closing && !!state?.allowed && !state.battery}
      onClose={close}
      title={t('Phone.background.ask_title')}
    >
      <div className={css.confirm}>
        <span>{t('Phone.background.ask_text')}</span>
        <div className={css.confirmActions}>
          <button type="button" className={css.flatButton} onClick={close}>
            {t('Phone.background.not_now')}
          </button>
          <button
            type="button"
            className={css.flatButton}
            onClick={() => {
              close();
              askBattery();
            }}
          >
            {t('Phone.background.allow')}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

/** Tells the Android app whether to receive messages without the page, and in which words. */
export function AndroidBackgroundFeature() {
  const { t } = useTranslation();
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [backgroundNotifications] = useSetting(settingsAtom, 'backgroundNotifications');
  const [privateReceipts] = useSetting(settingsAtom, 'hideActivity');
  const enabled = showNotifications && backgroundNotifications;
  const [asked, setAsked] = useState(wasAsked);
  const close = useCallback(() => {
    localStorage.setItem(ASKED_KEY, '1');
    setAsked(true);
  }, []);

  useEffect(() => {
    androidNotificationBridge()?.postMessage(
      androidNotification({ type: 'config', enabled, privateReceipts, words: androidWords(t) })
    );
  }, [t, enabled, privateReceipts]);

  return enabled && !asked && hasAndroidBackground() ? <BatteryQuestion onClose={close} /> : null;
}

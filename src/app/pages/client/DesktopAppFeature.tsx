import React, { useCallback, useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { isKeyHotkey } from 'is-hotkey';
import { useKeyDown } from '../../hooks/useKeyDown';
import { isDesktopApp, OPEN_SETTINGS_EVENT, setBadge, setMenu } from '../../plugins/desktopApp';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { getSettingsPath } from '../pathUtils';

function DesktopApp() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  // A space only adds up its rooms.
  const count = Array.from(roomToUnread.values()).reduce(
    (sum, { highlight, from }) => sum + (from === null ? highlight : 0),
    0
  );

  useEffect(() => setBadge(count), [count]);
  useEffect(() => () => setBadge(0), []);
  useEffect(() => setMenu(t), [t, i18n.resolvedLanguage]);

  useEffect(() => {
    // The desktop navigation opens its own dialog and takes the event; a narrow window has a page.
    const open = (event: Event) => {
      if (!event.defaultPrevented) navigate(getSettingsPath());
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, [navigate]);

  useKeyDown(
    window,
    useCallback((event) => {
      if (!isKeyHotkey('mod+,', event)) return;
      event.preventDefault();
      window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT, { cancelable: true }));
    }, [])
  );

  return null;
}

/** The app's icon, menus and system shortcuts in the desktop apps. */
export function DesktopAppFeature() {
  return isDesktopApp() ? <DesktopApp /> : null;
}

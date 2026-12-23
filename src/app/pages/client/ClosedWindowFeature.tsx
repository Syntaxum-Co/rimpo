import React, { useEffect, useMemo } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import {
  canKeepRunning,
  keepRunning,
  noPlaceForIconAtom,
  staysInDock,
  WINDOW_CLOSED_EVENT,
} from '../../plugins/closedWindow';
import { bringAppToFront } from '../../plugins/nativeNotifications';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { callEmbedAtom } from '../../state/callEmbed';
import { notificationPermission } from '../../utils/dom';

const TOLD_KEY = 'rimpo.closedWindowTold';

function KeepRunning() {
  const { t } = useTranslation();
  const [keep] = useSetting(settingsAtom, 'runAfterClosing');
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const inCall = !!useAtomValue(callEmbedAtom);
  const setNoPlace = useSetAtom(noPlaceForIconAtom);
  const unread = useMemo(
    () => Array.from(roomToUnread.values()).some(({ total }) => total > 0),
    [roomToUnread]
  );

  useEffect(() => {
    let current = true;
    const words = {
      open: t('Desktop.closed_window.open'),
      quit: t('Desktop.closed_window.quit'),
      about: unread ? t('Desktop.closed_window.unread') : 'Rimpo',
    };
    keepRunning({ keep, inCall, unread, words }).then((kept) => {
      if (current) setNoPlace(keep && !kept);
    });
    return () => {
      current = false;
    };
  }, [t, keep, inCall, unread, setNoPlace]);

  // The first time, says where rimpo went.
  useEffect(() => {
    const tell = () => {
      if (staysInDock() || localStorage.getItem(TOLD_KEY)) return;
      if (!notificationPermission('granted')) return;
      localStorage.setItem(TOLD_KEY, '1');
      const notice = new window.Notification(t('Desktop.closed_window.told_title'), {
        body: t('Desktop.closed_window.told_text'),
        silent: true,
      });
      notice.onclick = () => {
        bringAppToFront();
        notice.close();
      };
    };
    window.addEventListener(WINDOW_CLOSED_EVENT, tell);
    return () => window.removeEventListener(WINDOW_CLOSED_EVENT, tell);
  }, [t]);

  return null;
}

/** Keeps messages and reminders coming in the desktop apps after their window is closed. */
export function ClosedWindowFeature() {
  return canKeepRunning() ? <KeepRunning /> : null;
}

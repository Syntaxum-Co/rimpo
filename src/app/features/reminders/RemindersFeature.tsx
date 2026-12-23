import React, { useCallback, useEffect, useRef } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { MatrixClient, MatrixError, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import NotificationSound from '../../../../public/sound/notification.ogg';
import rimpoLogo from '../../../../public/rimpo.png';
import { useAccountData } from '../../hooks/useAccountData';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useInboxSelected } from '../../hooks/router/useInbox';
import { rememberNotifiedThread } from '../../pages/client/AndroidRoomFeatures';
import { getThreadRootId } from '../../pages/client/inbox/notificationTimeline';
import { mDirectAtom } from '../../state/mDirectList';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { androidNotification, androidNotificationBridge } from '../../utils/androidNotifications';
import { appInForeground, notificationPermission } from '../../utils/dom';
import { getMxIdLocalPart } from '../../utils/matrix';
import { getMemberDisplayName } from '../../utils/room';
import { Membership } from '../../../types/matrix/room';
import { takeUnnotified } from './notifiedReminders';
import { dueRemindersAtom, reminderClockAtom, remindersAtom } from './reminderAtoms';
import { parseReminders, Reminder, reminderKey, REMINDERS_EVENT } from './reminderList';
import { nextCheckIn, splitReminders } from './reminderTimes';
import { RemindDialog } from './RemindDialog';
import { useOpenReminder } from './useOpenReminder';

/** Keeps the reminders and which of them are due up to date, for everything that shows them. */
const useBindReminders = () => {
  const event = useAccountData(REMINDERS_EVENT);
  const [reminders, setReminders] = useAtom(remindersAtom);
  const setClock = useSetAtom(reminderClockAtom);

  useEffect(() => setReminders(parseReminders(event?.getContent())), [event, setReminders]);
  // Another account may sign in next.
  useEffect(() => () => setReminders([]), [setReminders]);

  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      const count = (clock: number) => splitReminders(reminders, clock).due.length;
      setClock((clock) => (count(clock) === count(now) ? clock : now));
      const wait = nextCheckIn(reminders, now);
      if (wait !== undefined) timer = window.setTimeout(check, wait);
    };
    check();
    // Back from sleep or from the background, where timers wait.
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('rimpo-app-resume', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('rimpo-app-resume', check);
    };
  }, [reminders, setClock]);
};

type Origin = { deleted?: boolean; sender?: string; threadRootId?: string };

/** Who wrote the message, and in which thread; asked from the server when it isn't loaded. */
const messageOrigin = async (mx: MatrixClient, room: Room, eventId: string): Promise<Origin> => {
  const local = room.findEventById(eventId);
  if (local) {
    return {
      deleted: local.isRedacted(),
      sender: local.getSender(),
      threadRootId: local.threadRootId,
    };
  }
  try {
    const event = await mx.fetchRoomEvent(room.roomId, eventId);
    return {
      deleted: !!event.unsigned?.redacted_because,
      sender: event.sender,
      threadRootId: getThreadRootId(event.content ?? {}),
    };
  } catch (error) {
    // Offline it still reminds, without the name.
    return { deleted: error instanceof MatrixError && error.errcode === 'M_NOT_FOUND' };
  }
};

/** Says on this device that a reminder is due, once, the way its settings ask for. */
function ReminderNotifications() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const audioRef = useRef<HTMLAudioElement>(null);
  const startedAt = useRef(Date.now());
  const all = useAtomValue(remindersAtom);
  const due = useAtomValue(dueRemindersAtom);
  const directs = useAtomValue(mDirectAtom);
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [notificationSound] = useSetting(settingsAtom, 'isNotificationSounds');
  const inActivity = useInboxSelected();
  const open = useOpenReminder();

  /** The room and the name, as for a message. The text is only in the app. */
  const notify = useCallback(
    async (reminder: Reminder) => {
      const room = mx.getRoom(reminder.room_id);
      if (room?.getMyMembership() !== Membership.Join) return;
      const { deleted, sender, threadRootId } = await messageOrigin(mx, room, reminder.event_id);
      if (deleted) return;
      const name = sender && (getMemberDisplayName(room, sender) ?? getMxIdLocalPart(sender));
      const body = name ? t('Reminders.message_from', { name }) : t('Room.saved.no_text');
      const bridge = androidNotificationBridge();
      if (showNotifications && bridge) {
        rememberNotifiedThread(room.roomId, threadRootId);
        bridge.postMessage(
          androidNotification({
            type: 'message',
            event: `reminder ${reminderKey(reminder)}`,
            time: Date.now(),
            title: room.name,
            sender: t('Reminders.reminder'),
            body,
            room: room.roomId,
            direct: directs.has(room.roomId),
            canReply: room.maySendMessage(),
          })
        );
      } else if (showNotifications && notificationPermission('granted')) {
        const notification = new window.Notification(t('Reminders.in_room', { room: room.name }), {
          icon: rimpoLogo,
          badge: rimpoLogo,
          body,
          silent: true,
          // Another tab's takes its place instead of standing beside it.
          tag: reminderKey(reminder),
        });
        notification.onclick = () => {
          window.focus();
          open(reminder.room_id, reminder.event_id, threadRootId);
          notification.close();
        };
      }
      if (notificationSound) await audioRef.current?.play();
    },
    [mx, t, directs, open, showNotifications, notificationSound]
  );
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const seen = useRef(false);
  // In Activity it appears before their eyes.
  seen.current = inActivity;

  useEffect(() => {
    const fresh = takeUnnotified(window.localStorage, mx.getSafeUserId(), {
      due,
      all,
      startedAt: startedAt.current,
    });
    if (seen.current && appInForeground()) return;
    // A sound or a notification the system refuses leaves the reminder in Activity.
    fresh.forEach((reminder) => notifyRef.current(reminder).catch(() => undefined));
  }, [mx, due, all]);

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <audio ref={audioRef} style={{ display: 'none' }}>
      <source src={NotificationSound} type="audio/ogg" />
    </audio>
  );
}

/** Everything reminders need while the app is open. */
export function RemindersFeature() {
  useBindReminders();
  return (
    <>
      <ReminderNotifications />
      <RemindDialog />
    </>
  );
}

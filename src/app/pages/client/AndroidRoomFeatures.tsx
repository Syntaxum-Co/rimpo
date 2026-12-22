import { useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { MatrixClient, MsgType } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { setRoomShortcuts } from '../../plugins/android/ui';
import { useSetting } from '../../state/hooks/settings';
import { allRoomsAtom } from '../../state/room-list/roomList';
import { settingsAtom } from '../../state/settings';
import {
  androidNotification,
  androidNotificationBridge,
  NotificationAction,
  NOTIFICATION_ACTION_EVENT,
  parseNotificationAction,
} from '../../utils/androidNotifications';
import { nameInitials } from '../../utils/common';
import { markAsRead, markThreadAsRead } from '../../utils/notifications';
import { factoryRoomIdByActivity } from '../../utils/sort';

const MAX_SHORTCUTS = 4;

/** Keeps the launcher's shortcuts on the most recently active conversations. */
export function AndroidShortcutsFeature() {
  const mx = useMatrixClient();
  const rooms = useAtomValue(allRoomsAtom);
  const selectedRoomId = useSelectedRoom();

  useEffect(() => {
    const publish = () => {
      const recent = rooms
        .filter((id) => {
          const room = mx.getRoom(id);
          return room && !room.isSpaceRoom();
        })
        .sort(factoryRoomIdByActivity(mx))
        .slice(0, MAX_SHORTCUTS)
        .map((id) => {
          const name = mx.getRoom(id)?.name ?? '';
          return {
            room: id,
            name,
            initial: nameInitials(name.replace(/^[#@]/, '')).toLocaleUpperCase(),
          };
        });
      setRoomShortcuts(recent);
    };
    publish();
    window.addEventListener('rimpo-app-resume', publish);
    return () => window.removeEventListener('rimpo-app-resume', publish);
  }, [mx, rooms, selectedRoomId]);

  return null;
}

/**
 * The thread of the last message each room notified, so a reply typed in the notification lands
 * next to what it answers.
 */
const notifiedThreads = new Map<string, string | undefined>();
export const rememberNotifiedThread = (roomId: string, threadRootId: string | undefined) =>
  notifiedThreads.set(roomId, threadRootId);

const runAction = async (mx: MatrixClient, action: NotificationAction, privateReceipt: boolean) => {
  const room = mx.getRoom(action.room);
  if (!room) throw new Error('Unknown room');
  const threadId = notifiedThreads.get(room.roomId);
  if (action.text) {
    // Encrypted rooms encrypt it, as from the composer. If it fails it stays in the conversation
    // as a message that was not sent, with its Retry.
    await mx.sendMessage(room.roomId, threadId ?? null, {
      msgtype: MsgType.Text,
      body: action.text,
    });
  }
  const read = Promise.all([
    markAsRead(mx, room.roomId, privateReceipt),
    ...(threadId ? [room.getThread(threadId)] : []).map(
      (thread) => thread && markThreadAsRead(mx, thread, privateReceipt)
    ),
  ]);
  // The reply was sent: a receipt that fails must not say otherwise.
  await (action.text ? read.catch(() => undefined) : read);
};

/** Does what was tapped on a notification: sends the reply, or marks the room as read. */
export function AndroidNotificationActions() {
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');

  useEffect(() => {
    const handle = async (event: Event) => {
      const action = parseNotificationAction((event as CustomEvent<unknown>).detail);
      if (!action) return;
      const ok = await runAction(mx, action, hideActivity).then(
        () => true,
        () => false
      );
      androidNotificationBridge()?.postMessage(
        androidNotification({ type: 'actionDone', id: action.id, ok })
      );
    };
    window.addEventListener(NOTIFICATION_ACTION_EVENT, handle);
    return () => window.removeEventListener(NOTIFICATION_ACTION_EVENT, handle);
  }, [mx, hideActivity]);

  return null;
}

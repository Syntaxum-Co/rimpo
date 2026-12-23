import { useAtomValue } from 'jotai';
import React, { ReactNode, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ClientEvent,
  MatrixClient,
  MatrixEvent,
  MatrixEventEvent,
  Room,
  RoomEvent,
  RoomEventHandlerMap,
  SyncState,
} from 'matrix-js-sdk';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import {
  mentionsUser,
  notificationPreview,
  replyTarget,
  shouldNotify,
} from '../../utils/notifyDecision';
import { SyncBacklog } from '../../utils/syncBacklog';
import { messagePreviewText } from '../../utils/previewText';
import { notifiesByRules } from '../../features/polls/pollNotify';
import rimpoLogo from '../../../../public/rimpo.png';
import rimpoIcon from '../../../../public/rimpo-icon.svg';
import rimpoUnreadLogo from '../../../../public/rimpo-icon-unread.svg';
import rimpoHighlightLogo from '../../../../public/rimpo-icon-highlight.svg';
import NotificationSound from '../../../../public/sound/notification.ogg';
import InviteSound from '../../../../public/sound/invite.ogg';
import {
  androidNotification,
  androidNotificationBridge,
  askAndroidNotificationsOnce,
  OPEN_ROOM_EVENT,
} from '../../utils/androidNotifications';
import { appInForeground, notificationPermission, setFavicon } from '../../utils/dom';
import { useSetting } from '../../state/hooks/settings';
import { mDirectAtom } from '../../state/mDirectList';
import { settingsAtom } from '../../state/settings';
import { allInvitesAtom } from '../../state/room-list/inviteList';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { getInboxInvitesPath } from '../pathUtils';
import { getMemberDisplayName, getNotificationType, isNotificationEvent } from '../../utils/room';
import { NotificationType } from '../../../types/matrix/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { useInboxNotificationsSelected } from '../../hooks/router/useInbox';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import {
  AndroidNotificationActions,
  AndroidShortcutsFeature,
  rememberNotifiedThread,
} from './AndroidRoomFeatures';
import { ClosedWindowFeature } from './ClosedWindowFeature';
import { DesktopAppFeature } from './DesktopAppFeature';
import { AndroidBackgroundFeature } from './AndroidBackgroundFeature';
import { ShareSheet } from './phone/share/ShareSheet';
import { NotesRoomFeature } from '../../features/notes/useNotes';
import { bringAppToFront } from '../../plugins/nativeNotifications';
import { useOpenReminder } from '../../features/reminders/useOpenReminder';
import { RemindersFeature } from '../../features/reminders/RemindersFeature';
import { ReadingFeature } from '../../features/agents/reading/ReadingFeature';
import { StatusFeature } from '../../features/status/StatusFeature';
import { TasksFeature } from '../../features/tasks/TasksFeature';
import { ScheduledMessagesFeature } from '../../features/room/scheduled/ScheduledMessagesFeature';
import { ApprovalWatcher } from '../../features/agents/approvals/usePendingApprovals';

function SystemEmojiFeature() {
  const [twitterEmoji] = useSetting(settingsAtom, 'twitterEmoji');

  if (twitterEmoji) {
    document.documentElement.style.setProperty('--font-emoji', 'Twemoji');
  } else {
    document.documentElement.style.setProperty('--font-emoji', 'Twemoji_DISABLED');
  }

  return null;
}

function PageZoomFeature() {
  const [pageZoom] = useSetting(settingsAtom, 'pageZoom');

  if (pageZoom === 100) {
    document.documentElement.style.removeProperty('font-size');
  } else {
    document.documentElement.style.setProperty('font-size', `calc(1em * ${pageZoom / 100})`);
  }

  return null;
}

function FaviconUpdater() {
  const roomToUnread = useAtomValue(roomToUnreadAtom);

  useEffect(() => {
    let notification = false;
    let highlight = false;
    roomToUnread.forEach((unread) => {
      if (unread.total > 0) {
        notification = true;
      }
      if (unread.highlight > 0) {
        highlight = true;
      }
    });

    if (notification) {
      setFavicon(highlight ? rimpoHighlightLogo : rimpoUnreadLogo);
    } else {
      setFavicon(rimpoIcon);
    }
  }, [roomToUnread]);

  return null;
}

const isSyncing = (mx: MatrixClient) => mx.getSyncState() === SyncState.Syncing;

/** Android plays its own sound for what it shows while the app is out of sight. */
const pageMakesSound = () => !androidNotificationBridge() || appInForeground();

function InviteNotifications() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const invites = useAtomValue(allInvitesAtom);
  const mx = useMatrixClient();
  const known = useRef<Set<string>>(new Set());
  // What is there before the first full sync is not news. Later a lost connection is no reason
  // to say nothing about an invitation.
  const synced = useRef(isSyncing(mx));

  const navigate = useNavigate();
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [notificationSound] = useSetting(settingsAtom, 'isNotificationSounds');
  const { t } = useTranslation();

  const notify = useCallback(
    (count: number) => {
      const noti = new window.Notification('Rimpo', {
        icon: rimpoLogo,
        badge: rimpoLogo,
        body:
          count > 1
            ? t('Desktop.notifications.invites', { count })
            : t('Desktop.notifications.invite'),
        silent: true,
      });

      noti.onclick = () => {
        bringAppToFront();
        if (!window.closed) navigate(getInboxInvitesPath());
        noti.close();
      };
    },
    [navigate, t]
  );

  const playSound = useCallback(() => {
    const audioElement = audioRef.current;
    audioElement?.play();
  }, []);

  useEffect(() => {
    const fresh = invites.filter((roomId) => !known.current.has(roomId));
    known.current = new Set(invites);
    if (isSyncing(mx)) synced.current = true;
    if (fresh.length > 0 && synced.current) {
      const count = fresh.length;
      if (showNotifications) {
        const bridge = androidNotificationBridge();
        if (bridge) {
          bridge.postMessage(
            androidNotification({
              type: 'invite',
              key: fresh[fresh.length - 1],
              title: 'Rimpo',
              body:
                count > 1
                  ? t('Desktop.notifications.invites', { count })
                  : t('Desktop.notifications.invite'),
            })
          );
        } else if (notificationPermission('granted')) notify(count);
      }

      if (notificationSound && pageMakesSound()) {
        playSound();
      }
    }
  }, [mx, invites, showNotifications, notificationSound, notify, playSound, t]);

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <audio ref={audioRef} style={{ display: 'none' }}>
      <source src={InviteSound} type="audio/ogg" />
    </audio>
  );
}

function MessageNotifications() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const shown = useRef(new Map<string, Notification>());
  const notifiedRef = useRef<Set<string>>(new Set());
  const mDirects = useAtomValue(mDirectAtom);
  const mx = useMatrixClient();
  const backlog = useRef(new SyncBacklog<[MatrixEvent, Room]>(isSyncing(mx)));
  const useAuthentication = useMediaAuthentication();
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [notificationSound] = useSetting(settingsAtom, 'isNotificationSounds');

  const openMessage = useOpenReminder();
  const { t } = useTranslation();
  const notificationSelected = useInboxNotificationsSelected();
  const selectedRoomId = useSelectedRoom();

  const notify = useCallback(
    ({
      roomName,
      roomAvatar,
      username,
      roomId,
      eventId,
      threadRootId,
    }: {
      roomName: string;
      roomAvatar?: string;
      username: string;
      roomId: string;
      eventId: string;
      threadRootId?: string;
    }) => {
      const noti = new window.Notification(roomName, {
        icon: roomAvatar,
        badge: roomAvatar,
        body: t('Desktop.notifications.message_from', { name: username }),
        silent: true,
        // A room has one, about its newest message.
        tag: roomId,
      });

      noti.onclick = () => {
        bringAppToFront();
        if (!window.closed) openMessage(roomId, eventId, threadRootId);
        noti.close();
        shown.current.delete(roomId);
      };
      shown.current.set(roomId, noti);
    },
    [openMessage, t]
  );

  // Read here or on another device: nothing to tell any more.
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const unreadBefore = useRef<Set<string>>(new Set());
  useEffect(() => {
    const now = new Set(roomToUnread.keys());
    const close = (roomId: string) => {
      shown.current.get(roomId)?.close();
      shown.current.delete(roomId);
    };
    unreadBefore.current.forEach((roomId) => !now.has(roomId) && close(roomId));
    unreadBefore.current = now;
    if (selectedRoomId && appInForeground()) close(selectedRoomId);
  }, [roomToUnread, selectedRoomId]);

  const playSound = useCallback(() => {
    const audioElement = audioRef.current;
    audioElement?.play();
  }, []);

  useEffect(() => {
    const consider = (mEvent: MatrixEvent, room: Room) => {
      if (mEvent.isDecryptionFailure()) return;
      if (appInForeground() && (selectedRoomId === room.roomId || notificationSelected)) {
        const event = mEvent.getId();
        if (event) {
          androidNotificationBridge()?.postMessage(androidNotification({ type: 'seen', event }));
        }
        return;
      }
      if (
        !isNotificationEvent(mEvent) ||
        getNotificationType(mx, room.roomId) === NotificationType.Mute
      ) {
        return;
      }
      const sender = mEvent.getSender();
      const eventId = mEvent.getId();
      const myId = mx.getUserId();
      if (!sender || !eventId || !myId || sender === myId) return;
      if (notifiedRef.current.has(eventId)) return;

      const content = mEvent.getContent();
      const target = replyTarget(content);
      const wanted = shouldNotify({
        pushNotify: notifiesByRules(mx, mEvent),
        msgtype: content.msgtype,
        direct: mDirects.has(room.roomId),
        mentionsMe: mentionsUser(content, myId),
        repliesToMe: !!target && room.findEventById(target)?.getSender() === myId,
      });
      if (!wanted) return;
      notifiedRef.current.add(eventId);
      if (notifiedRef.current.size > 500) notifiedRef.current.clear();

      const bridge = androidNotificationBridge();
      const senderName = getMemberDisplayName(room, sender) ?? getMxIdLocalPart(sender) ?? sender;
      if (showNotifications && bridge) {
        rememberNotifiedThread(room.roomId, mEvent.isThreadRoot ? undefined : mEvent.threadRootId);
        bridge.postMessage(
          androidNotification({
            type: 'message',
            event: eventId,
            time: mEvent.getTs(),
            title: room.name ?? 'Rimpo',
            sender: senderName,
            body:
              notificationPreview(
                mEvent.getType(),
                content,
                {
                  image: t('Desktop.notifications.image'),
                  video: t('Desktop.notifications.video'),
                  audio: t('Desktop.notifications.audio'),
                  voice: t('Voice.message'),
                  file: t('Desktop.notifications.file'),
                },
                messagePreviewText
              ) ?? t('Desktop.notifications.message_from', { name: senderName }),
            room: room.roomId,
            direct: mDirects.has(room.roomId),
            canReply: room.maySendMessage(),
          })
        );
      }
      if (showNotifications && !bridge && notificationPermission('granted')) {
        const avatarMxc =
          room.getAvatarFallbackMember()?.getMxcAvatarUrl() ?? room.getMxcAvatarUrl();
        notify({
          roomName: room.name ?? 'Unknown',
          roomAvatar: avatarMxc
            ? mxcUrlToHttp(mx, avatarMxc, useAuthentication, 96, 96, 'crop') ?? undefined
            : undefined,
          username: senderName,
          roomId: room.roomId,
          eventId,
          threadRootId: mEvent.isThreadRoot ? undefined : mEvent.threadRootId,
        });
      }

      if (notificationSound && pageMakesSound()) {
        playSound();
      }
    };

    const receive = (mEvent: MatrixEvent, room: Room) => {
      // Encrypted events reach the timeline before they are decrypted: decide once they are.
      if (mEvent.isEncrypted() && mEvent.getClearContent() === null) {
        if (!mEvent.isDecryptionFailure()) {
          mEvent.once(MatrixEventEvent.Decrypted, (decrypted) => consider(decrypted, room));
        }
        return;
      }
      consider(mEvent, room);
    };

    const handleTimelineEvent: RoomEventHandlerMap[RoomEvent.Timeline] = (
      mEvent,
      room,
      toStartOfTimeline,
      removed,
      data
    ) => {
      if (!room || !data.liveEvent || room.isSpaceRoom()) return;
      if (mEvent.getSender() === mx.getUserId()) return;
      if (backlog.current.accept([mEvent, room], isSyncing(mx))) receive(mEvent, room);
    };

    const handleSync = (state: SyncState) => {
      if (state !== SyncState.Syncing) return;
      const userId = mx.getSafeUserId();
      backlog.current.restored().forEach(([mEvent, room]) => {
        const eventId = mEvent.getId();
        if (eventId && !room.hasUserReadEvent(userId, eventId)) receive(mEvent, room);
      });
    };

    mx.on(RoomEvent.Timeline, handleTimelineEvent);
    mx.on(ClientEvent.Sync, handleSync);
    return () => {
      mx.removeListener(ClientEvent.Sync, handleSync);
      mx.removeListener(RoomEvent.Timeline, handleTimelineEvent);
    };
  }, [
    mx,
    notificationSound,
    notificationSelected,
    showNotifications,
    playSound,
    notify,
    selectedRoomId,
    useAuthentication,
    mDirects,
    t,
  ]);

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <audio ref={audioRef} style={{ display: 'none' }}>
      <source src={NotificationSound} type="audio/ogg" />
    </audio>
  );
}

/** On Android: ask for the notification permission once, and open the room of a tapped notification. */
function AndroidNotificationFeature() {
  const mx = useMatrixClient();
  const { navigateRoom } = useRoomNavigate();
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const unreadBefore = useRef<Set<string>>(new Set());

  // A room read here or on another device takes its notification away.
  useEffect(() => {
    const bridge = androidNotificationBridge();
    const now = new Set(roomToUnread.keys());
    if (bridge) {
      unreadBefore.current.forEach((roomId) => {
        if (!now.has(roomId))
          bridge.postMessage(androidNotification({ type: 'clear', room: roomId }));
      });
    }
    unreadBefore.current = now;
  }, [roomToUnread]);

  // Opening a room clears it too: agents' notices notify without counting as unread.
  const selectedRoomId = useSelectedRoom();
  useEffect(() => {
    const bridge = androidNotificationBridge();
    if (!bridge || !selectedRoomId) return undefined;
    const clear = () =>
      bridge.postMessage(androidNotification({ type: 'clear', room: selectedRoomId }));
    clear();
    // Back from the background into the same room: what arrived meanwhile is now seen.
    window.addEventListener('rimpo-app-resume', clear);
    return () => window.removeEventListener('rimpo-app-resume', clear);
  }, [selectedRoomId]);

  useEffect(() => {
    askAndroidNotificationsOnce();
  }, []);

  useEffect(() => {
    const win = window as Window & { rimpoOpenRoom?: unknown };
    const openRoom = (roomId: unknown) => {
      win.rimpoOpenRoom = undefined;
      if (typeof roomId === 'string' && mx.getRoom(roomId)) navigateRoom(roomId);
    };
    const open = (event: Event) => openRoom((event as CustomEvent<unknown>).detail);
    // A tap that started the app arrived before this listener.
    if (win.rimpoOpenRoom) openRoom(win.rimpoOpenRoom);
    window.addEventListener(OPEN_ROOM_EVENT, open);
    return () => window.removeEventListener(OPEN_ROOM_EVENT, open);
  }, [mx, navigateRoom]);

  return null;
}

type ClientNonUIFeaturesProps = {
  children: ReactNode;
};

export function ClientNonUIFeatures({ children }: ClientNonUIFeaturesProps) {
  return (
    <>
      <SystemEmojiFeature />
      <PageZoomFeature />
      <FaviconUpdater />
      <InviteNotifications />
      <MessageNotifications />
      <AndroidNotificationFeature />
      <AndroidBackgroundFeature />
      <ClosedWindowFeature />
      <DesktopAppFeature />
      <AndroidNotificationActions />
      <AndroidShortcutsFeature />
      <ShareSheet />
      <NotesRoomFeature />
      <ApprovalWatcher />
      <RemindersFeature />
      <TasksFeature />
      <StatusFeature />
      <ReadingFeature />
      <ScheduledMessagesFeature />
      {children}
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EventTimelineSetHandlerMap,
  EventType,
  MatrixClient,
  RelationType,
  Room,
  RoomEvent,
} from 'matrix-js-sdk';
import { IRTCNotificationContent, RTCNotificationType } from 'matrix-js-sdk/lib/matrixrtc/types';
import { CryptoBackend } from 'matrix-js-sdk/lib/common-crypto/CryptoBackend';
import { StateEvent } from '../../types/matrix/room';
import { bringAppToFront } from '../plugins/nativeNotifications';
import { useSetting } from '../state/hooks/settings';
import { settingsAtom } from '../state/settings';
import {
  AndroidCall,
  OPEN_CALL_EVENT,
  androidNotification,
  androidNotificationBridge,
  parseAndroidCall,
} from '../utils/androidNotifications';
import { appInForeground, notificationPermission } from '../utils/dom';
import { getMxIdLocalPart } from '../utils/matrix';
import { getMemberDisplayName, getStateEvent } from '../utils/room';
import { useCallMembersChange, useCallSession } from './useCall';
import { useMatrixClient } from './useMatrixClient';
import { getPowersLevelFromMatrixEvent } from './usePowerLevels';
import { getRoomCreatorsForRoomId } from './useRoomCreators';
import { getRoomPermissionsAPI } from './useRoomPermissions';

export type IncomingCallInfo = {
  room: Room;
  /** The notification that rings; a decline points at it. */
  eventId: string;
  sender: string;
  /** When it stops ringing. */
  until: number;
  intent?: string;
  notificationType: RTCNotificationType;
  /** Already accepted, on Android's own notification or call screen. */
  answered?: boolean;
};

const DEFAULT_LIFETIME = 30_000;
const MAX_LIFETIME = 120_000;

const mayJoinCall = (mx: MatrixClient, room: Room): boolean => {
  const powerLevels = getPowersLevelFromMatrixEvent(
    getStateEvent(room, StateEvent.RoomPowerLevels)
  );
  const creators = getRoomCreatorsForRoomId(mx, room.roomId);
  return getRoomPermissionsAPI(creators, powerLevels).stateEvent(
    StateEvent.GroupCallMemberPrefix,
    mx.getSafeUserId()
  );
};

const inJoinedCall = (mx: MatrixClient, room: Room): boolean =>
  mx.matrixRTC
    .getRoomSession(room)
    .memberships.some((membership) => membership.userId === mx.getSafeUserId());

/**
 * The call that comes in, until it is answered, declined or over, here or on another device. On
 * Android the app itself rings while it is out of sight (Ringing.kt), and hands the call over.
 */
export const useIncomingCall = (): [IncomingCallInfo | undefined, () => void] => {
  const mx = useMatrixClient();
  const [call, setCall] = useState<IncomingCallInfo>();
  const done = useRef(new Set<string>());
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [background] = useSetting(settingsAtom, 'backgroundNotifications');
  const appRings = showNotifications && background;

  const finish = useCallback((eventId: string) => {
    done.current.add(eventId);
    androidNotificationBridge()?.postMessage(
      androidNotification({ type: 'callDone', event: eventId })
    );
    setCall((current) => (current?.eventId === eventId ? undefined : current));
  }, []);

  useEffect(() => {
    const handleTimelineEvent: EventTimelineSetHandlerMap[RoomEvent.Timeline] = async (
      event,
      room,
      toStartOfTimeline,
      removed,
      data
    ) => {
      // Only what refers to another event can be about a call: the rest is not worth decrypting.
      const relation = event.getRelation();
      if (relation?.rel_type !== RelationType.Reference || !relation.event_id) return;
      if (!room || room.isCallRoom() || !data.liveEvent) return;

      if (event.isEncrypted()) {
        if (!event.isBeingDecrypted()) {
          await event.attemptDecryption(mx.getCrypto() as CryptoBackend);
        }
        await event.getDecryptionPromise();
      }

      const sender = event.getSender();
      if (sender === mx.getSafeUserId()) {
        // Declined on another device.
        if (event.getType() === EventType.RTCDecline) finish(relation.event_id);
        return;
      }
      const eventId = event.getId();
      if (event.getType() !== EventType.RTCNotification || !sender || !eventId) return;

      const content = event.getContent<IRTCNotificationContent>();
      const sent = content.sender_ts - event.getTs() > 20000 ? event.getTs() : content.sender_ts;
      const until = sent + Math.min(content.lifetime ?? DEFAULT_LIFETIME, MAX_LIFETIME);
      const mention =
        content['m.mentions']?.room ||
        content['m.mentions']?.user_ids?.includes(mx.getSafeUserId());
      if (!mention || Date.now() >= until || done.current.has(eventId)) return;
      if (!mayJoinCall(mx, room)) return;
      const outOfSight =
        (window as Window & { rimpoAppForeground?: boolean }).rimpoAppForeground === false;
      if (androidNotificationBridge() && outOfSight && appRings) return;

      setCall({
        room,
        eventId,
        sender,
        until,
        intent:
          'm.call.intent' in content && typeof content['m.call.intent'] === 'string'
            ? content['m.call.intent']
            : undefined,
        notificationType: content.notification_type,
      });
    };
    mx.on(RoomEvent.Timeline, handleTimelineEvent);
    return () => {
      mx.removeListener(RoomEvent.Timeline, handleTimelineEvent);
    };
  }, [mx, appRings, finish]);

  // The call that rang without the page.
  useEffect(() => {
    const win = window as Window & { rimpoOpenCall?: unknown };
    const open = () => {
      const given: AndroidCall | undefined = parseAndroidCall(win.rimpoOpenCall);
      win.rimpoOpenCall = undefined;
      const room = given && mx.getRoom(given.room);
      if (!given || !room || done.current.has(given.event) || !mayJoinCall(mx, room)) return;
      setCall({
        room,
        eventId: given.event,
        sender: given.sender,
        until: given.until,
        intent: given.video ? 'video' : undefined,
        notificationType: 'ring',
        answered: given.answer,
      });
    };
    open();
    window.addEventListener(OPEN_CALL_EVENT, open);
    return () => window.removeEventListener(OPEN_CALL_EVENT, open);
  }, [mx]);

  // Out of sight again: the app goes on ringing.
  useEffect(() => {
    if (!androidNotificationBridge() || !appRings) return undefined;
    const leave = () => setCall(undefined);
    window.addEventListener('rimpo-app-pause', leave);
    return () => window.removeEventListener('rimpo-app-pause', leave);
  }, [appRings]);

  const eventId = call?.eventId;
  const end = useCallback(() => {
    if (eventId) finish(eventId);
  }, [eventId, finish]);

  return [call, end];
};

/** Ends a ringing call when it runs out, everyone leaves, or another device of the person joins. */
export const useRingEnds = (call: IncomingCallInfo, onEnd: () => void): void => {
  const mx = useMatrixClient();
  const { room, until, notificationType } = call;
  const wasIn = useRef(inJoinedCall(mx, room));

  useCallMembersChange(
    useCallSession(room),
    useCallback(
      (members) => {
        const joined = members.some((member) => member.userId === mx.getSafeUserId());
        if (members.length === 0 || (joined && !wasIn.current)) onEnd();
      },
      [mx, onEnd]
    )
  );

  useEffect(() => {
    // A card about a call in a room stays for as long as there is a call to join.
    if (notificationType !== 'ring') return undefined;
    const timer = window.setTimeout(onEnd, Math.max(0, until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [notificationType, until, onEnd]);
};

/** Says who calls while the window is behind others or closed; Android's app does that itself. */
export const useCallNotification = (call: IncomingCallInfo): void => {
  const { t } = useTranslation();
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const { room, sender, intent, notificationType } = call;

  useEffect(() => {
    if (androidNotificationBridge() || appInForeground()) return undefined;
    if (!showNotifications || !notificationPermission('granted')) return undefined;
    const name = getMemberDisplayName(room, sender) ?? getMxIdLocalPart(sender) ?? sender;
    const kind = intent === 'video' ? 'Phone.call.incoming_video' : 'Phone.call.incoming_voice';
    const ring = notificationType === 'ring';
    const notice = new window.Notification(ring ? name : room.name, {
      body: ring ? t(kind) : t('Phone.call.started', { name }),
      silent: true,
    });
    notice.onclick = () => {
      bringAppToFront();
      notice.close();
    };
    return () => notice.close();
  }, [t, showNotifications, room, sender, intent, notificationType]);
};

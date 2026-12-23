import { useCallback, useEffect, useState } from 'react';
import { atom, useAtom } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { CallMembership } from 'matrix-js-sdk/lib/matrixrtc/CallMembership';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { usePowerLevelsContext } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useLivekitSupport } from '../../../../hooks/useLivekitSupport';
import { useCallMembers, useCallSession } from '../../../../hooks/useCall';
import { useCallEmbed, useCallStart } from '../../../../hooks/useCallEmbed';
import { webRTCSupported } from '../../../../utils/rtc';
import { StateEvent } from '../../../../../types/matrix/room';

export { callPeople, formatElapsed } from '../data/call';

/** The phone call screen is open (on top of every screen) rather than minimized to its bar. */
export const phoneCallOpenAtom = atom<boolean>(false);

/** An incoming call is ringing on its own screen, which paints the system bars. */
export const phoneRingingAtom = atom<boolean>(false);

export type RoomCall = {
  /** People in the room's call, the user included once joined. */
  members: CallMembership[];
  /** The user may start or join a call here, and this server and browser can carry it. */
  canCall: boolean;
  /** Why not, when the reason is the room's or the server's. */
  blocked?: 'server' | 'permission';
  /** The user's call is in this room. */
  here: boolean;
  /** The user is in a call in another room. */
  elsewhere?: Room;
  /** Starts a call here, or opens the one already running here. */
  start: (video: boolean) => void;
};

/** A room's call: who is in it, whether the user can take part, and how to start it. */
export const useRoomCall = (room: Room, direct: boolean): RoomCall => {
  const mx = useMatrixClient();
  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const allowed = permissions.stateEvent(StateEvent.GroupCallMemberPrefix, mx.getSafeUserId());
  const livekit = useLivekitSupport();
  const members = useCallMembers(useCallSession(room));
  const callEmbed = useCallEmbed();
  const startCall = useCallStart(direct);
  const [, setOpen] = useAtom(phoneCallOpenAtom);

  const here = callEmbed?.roomId === room.roomId;
  const elsewhere = callEmbed && !here ? callEmbed.room : undefined;

  let blocked: RoomCall['blocked'];
  if (!allowed) blocked = 'permission';
  // The server's lack comes first: no role can help with that.
  if (!livekit) blocked = 'server';

  const start = useCallback(
    (video: boolean) => {
      if (elsewhere) return;
      if (!here) startCall(room, { microphone: true, video, sound: true });
      setOpen(true);
    },
    [elsewhere, here, startCall, room, setOpen]
  );

  return {
    members,
    canCall: allowed && livekit && webRTCSupported(),
    blocked,
    here,
    elsewhere,
    start,
  };
};

/** Seconds since `since`, ticking every second; undefined until `since` is set. */
export const useElapsed = (since?: number): number | undefined => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (since === undefined) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);
  return since === undefined ? undefined : Math.max(0, Math.floor((now - since) / 1000));
};

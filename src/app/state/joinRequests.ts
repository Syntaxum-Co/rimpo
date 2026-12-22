import { atom, useSetAtom } from 'jotai';
import { useEffect } from 'react';
import {
  MatrixClient,
  MatrixEvent,
  Room,
  RoomEvent,
  RoomState,
  RoomStateEvent,
} from 'matrix-js-sdk';
import { Membership } from '../../types/matrix/room';
import { asksToJoin } from '../utils/joinOrAsk';

/** Someone who asked to join a room where this account may let people in. */
export type JoinRequest = {
  roomId: string;
  userId: string;
  reason?: string;
  ts?: number;
};

export const joinRequestKey = ({ roomId, userId }: JoinRequest): string => `${roomId}|${userId}`;

/** The requests this account can answer in `room`: none where it may not invite. */
export const roomJoinRequests = (room: Room, myUserId: string): JoinRequest[] => {
  if (!asksToJoin(room.getJoinRule()) || room.getMyMembership() !== Membership.Join) return [];
  if (!room.canInvite(myUserId)) return [];
  return room.getMembersWithMembership(Membership.Knock).map((member) => {
    const reason = member.events.member?.getContent().reason;
    return {
      roomId: room.roomId,
      userId: member.userId,
      reason: typeof reason === 'string' && reason.trim() ? reason.trim() : undefined,
      ts: member.events.member?.getTs(),
    };
  });
};

const sameRequests = (a: readonly JoinRequest[], b: readonly JoinRequest[]) =>
  a.length === b.length &&
  a.every(
    (request, index) =>
      joinRequestKey(request) === joinRequestKey(b[index]) && request.ts === b[index].ts
  );

/** `all` with the requests of one room replaced; the same array when nothing changed. */
export const replaceRoomRequests = (
  all: readonly JoinRequest[],
  roomId: string,
  requests: readonly JoinRequest[]
): readonly JoinRequest[] => {
  const current = all.filter((request) => request.roomId === roomId);
  if (sameRequests(current, requests)) return all;
  return [...all.filter((request) => request.roomId !== roomId), ...requests];
};

/** Requests to join waiting for an answer, in every room where this account can give one. */
export const joinRequestsAtom = atom<readonly JoinRequest[]>([]);

export const useBindJoinRequestsAtom = (mx: MatrixClient) => {
  const setRequests = useSetAtom(joinRequestsAtom);

  useEffect(() => {
    const me = mx.getSafeUserId();
    // Members load lazily, so a request older than the last messages is only known after this.
    const loaded = new Set<string>();
    let active = true;

    const refresh = (room: Room) => {
      if (!active) return;
      const { roomId } = room;
      setRequests((all) => replaceRoomRequests(all, roomId, roomJoinRequests(room, me)));
      if (loaded.has(roomId) || !asksToJoin(room.getJoinRule()) || !room.canInvite(me)) return;
      loaded.add(roomId);
      room.loadMembersIfNeeded().then(
        () => refresh(room),
        () => loaded.delete(roomId)
      );
    };
    const handleState = (state: RoomState) => {
      const room = mx.getRoom(state.roomId);
      if (room) refresh(room);
    };
    const handleRoom = (room: Room) => refresh(room);
    // A member event reaches the state after the first listeners of the event have run.
    const handleEvent = (event: MatrixEvent, state: RoomState) => {
      if (event.getType() === 'm.room.power_levels') queueMicrotask(() => handleState(state));
    };

    setRequests(mx.getRooms().flatMap((room) => roomJoinRequests(room, me)));
    mx.getRooms().forEach(refresh);
    mx.on(RoomStateEvent.Update, handleState);
    mx.on(RoomStateEvent.Events, handleEvent);
    mx.on(RoomEvent.MyMembership, handleRoom);
    return () => {
      active = false;
      mx.off(RoomStateEvent.Update, handleState);
      mx.off(RoomStateEvent.Events, handleEvent);
      mx.off(RoomEvent.MyMembership, handleRoom);
    };
  }, [mx, setRequests]);
};

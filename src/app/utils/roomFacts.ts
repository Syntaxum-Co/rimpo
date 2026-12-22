import { HistoryVisibility, MatrixClient, Room } from 'matrix-js-sdk';
import { Membership, StateEvent } from '../../types/matrix/room';
import { getMxIdServer } from './matrix';
import { getSpaceChildren, getStateEvent, isSpace } from './room';

// Facts a room's own state gives about a decision, in plain words, shown where it is made.

export type RoomFact = {
  /** Translation key under `RoomFacts`. */
  key: string;
  params?: Record<string, string | number>;
  /** The server will most likely refuse the action. */
  warning?: true;
};

export type InviteFactsInput = {
  space: boolean;
  encrypted: boolean;
  history: HistoryVisibility;
  /** The history setting was changed after it was first set. */
  historyChanged: boolean;
  /** Whether the room accepts people from other servers. */
  federated: boolean;
  /** The server the room was created on. */
  homeServer?: string;
  /** Servers known to have a member in the room already. */
  knownServers: readonly string[];
  /** The invited person's server, once their full address is known. */
  inviteeServer?: string;
  /** Joined rooms that members of this space can enter without an invite. */
  openRooms: number;
};

/**
 * What a newcomer can read. The setting applies to each message as it is sent, so a setting that
 * changed says nothing sure about older messages. In an encrypted room the keys of earlier
 * messages go with the invite only from a verified device, so there it is a "may".
 */
const historyFact = ({ encrypted, history, historyChanged }: InviteFactsInput): RoomFact => {
  if (history === HistoryVisibility.WorldReadable) return { key: 'RoomFacts.invite.history_world' };
  if (history === HistoryVisibility.Shared) {
    return {
      key:
        encrypted || historyChanged
          ? 'RoomFacts.invite.history_some'
          : 'RoomFacts.invite.history_all',
    };
  }
  if (historyChanged) return { key: 'RoomFacts.invite.history_limited_later' };
  return {
    key:
      history === HistoryVisibility.Joined
        ? 'RoomFacts.invite.history_joined'
        : 'RoomFacts.invite.history_invited',
  };
};

/** What inviting someone means here, most important first. */
export const inviteFacts = (input: InviteFactsInput): RoomFact[] => {
  const { space, federated, homeServer, knownServers, inviteeServer, openRooms } = input;
  if (!federated && homeServer && inviteeServer && inviteeServer !== homeServer) {
    return [
      { key: 'RoomFacts.invite.server_refused', params: { server: homeServer }, warning: true },
    ];
  }
  const facts: RoomFact[] = [];
  if (!space) facts.push(historyFact(input));
  else if (openRooms > 0) {
    facts.push({ key: 'RoomFacts.invite.space_rooms', params: { count: openRooms } });
  }
  if (inviteeServer && !knownServers.includes(inviteeServer)) {
    facts.push({
      key: space ? 'RoomFacts.invite.server_space' : 'RoomFacts.invite.server_room',
      params: { server: inviteeServer },
    });
  }
  return facts;
};

/** Whether a room's join rule lets members of this space in without an invite. */
export const opensToSpace = (
  joinRules: Record<string, unknown> | undefined,
  spaceId: string
): boolean => {
  const rule = joinRules?.join_rule;
  if (rule !== 'restricted' && rule !== 'knock_restricted') return false;
  const allow = joinRules?.allow;
  return Array.isArray(allow) && allow.some((condition) => condition?.room_id === spaceId);
};

/**
 * The joined rooms in a space and the joined spaces inside it, each once. `read` gives a joined
 * room or space, and nothing for any other.
 */
export const joinedRoomsUnder = (
  spaceId: string,
  read: (roomId: string) => { space: boolean; children: readonly string[] } | undefined
): string[] => {
  const seen = new Set([spaceId]);
  const rooms: string[] = [];
  const visit = (parentId: string) => {
    read(parentId)?.children.forEach((id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const child = read(id);
      if (!child) return;
      if (child.space) visit(id);
      else rooms.push(id);
    });
  };
  visit(spaceId);
  return rooms;
};

const isJoined = (room: Room) => room.getMyMembership() === Membership.Join;

/** The facts about inviting this person (or, without one, anyone) to a room or space. */
export const readInviteFacts = (room: Room, inviteeId: string | undefined): RoomFact[] => {
  const mx = room.client;
  const space = isSpace(room);
  const create = getStateEvent(room, StateEvent.RoomCreate);
  const historyEvent = getStateEvent(room, StateEvent.RoomHistoryVisibility);
  const historyBefore = historyEvent?.getUnsigned();
  const servers = room.getJoinedMembers().map((member) => getMxIdServer(member.userId));

  return inviteFacts({
    space,
    encrypted: room.hasEncryptionStateEvent(),
    history: room.getHistoryVisibility(),
    historyChanged: !!(historyBefore?.prev_content || historyBefore?.replaces_state),
    federated: create?.getContent()['m.federate'] !== false,
    homeServer: getMxIdServer(create?.getSender() ?? ''),
    knownServers: servers.filter((server): server is string => !!server),
    inviteeServer: inviteeId ? getMxIdServer(inviteeId) : undefined,
    openRooms: space
      ? mx
          .getRooms()
          .filter(
            (candidate) =>
              isJoined(candidate) &&
              !isSpace(candidate) &&
              opensToSpace(
                getStateEvent(candidate, StateEvent.RoomJoinRules)?.getContent(),
                room.roomId
              )
          ).length
      : 0,
  });
};

/** How many rooms the account stays in after leaving this space. */
export const roomsKeptAfterLeaving = (mx: MatrixClient, spaceId: string): number =>
  joinedRoomsUnder(spaceId, (id) => {
    const room = mx.getRoom(id);
    if (!room || !isJoined(room)) return undefined;
    const space = isSpace(room);
    return { space, children: space ? getSpaceChildren(room) : [] };
  }).length;

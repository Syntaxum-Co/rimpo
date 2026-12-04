import { MatrixClient, Room } from 'matrix-js-sdk';
import { RoomTopicEventContent } from 'matrix-js-sdk/lib/types';
import {
  bannedInRooms,
  getCommonRooms,
  getDirectRoomAvatarUrl,
  getMemberDisplayName,
  getRoomAvatarUrl,
  getStateEvent,
  isDirectInvite,
  isSpace,
} from '../../../utils/room';
import { addRoomIdToMDirect, getMxIdLocalPart, guessDmRoomUserId } from '../../../utils/matrix';
import { StateEvent } from '../../../../types/matrix/room';
import { testBadWords } from '../../../plugins/bad-words';

// The inbox's invite data, shared by the desktop Invites page and the phone Activity tab.

export type InviteData = {
  room: Room;
  roomId: string;
  roomName: string;
  roomAvatar?: string;
  roomTopic?: string;
  roomAlias?: string;

  senderId: string;
  senderName: string;
  inviteTs?: number;
  reason?: string;

  isSpace: boolean;
  isDirect: boolean;
  isEncrypted: boolean;
};

export const makeInviteData = (
  mx: MatrixClient,
  room: Room,
  useAuthentication: boolean
): InviteData => {
  const userId = mx.getSafeUserId();
  const direct = isDirectInvite(room, userId);

  const roomAvatar = direct
    ? getDirectRoomAvatarUrl(mx, room, 96, useAuthentication)
    : getRoomAvatarUrl(mx, room, 96, useAuthentication);
  const roomName = room.name || room.getCanonicalAlias() || room.roomId;
  const roomTopic =
    getStateEvent(room, StateEvent.RoomTopic)?.getContent<RoomTopicEventContent>()?.topic ??
    undefined;

  const member = room.getMember(userId);
  const memberEvent = member?.events.member;

  const content = memberEvent?.getContent();
  const senderId = memberEvent?.getSender();

  const senderName = senderId
    ? getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId
    : undefined;
  const inviteTs = memberEvent?.getTs();
  const reason =
    content && 'reason' in content && typeof content.reason === 'string'
      ? content.reason
      : undefined;

  return {
    room,
    roomId: room.roomId,
    roomAvatar,
    roomName,
    roomTopic,
    roomAlias: room.getCanonicalAlias() ?? undefined,

    senderId: senderId ?? 'Unknown',
    senderName: senderName ?? 'Unknown',
    inviteTs,
    reason,

    isSpace: isSpace(room),
    isDirect: direct,
    isEncrypted: !!getStateEvent(room, StateEvent.RoomEncryption),
  };
};

export const hasBadWords = (invite: InviteData): boolean =>
  testBadWords(invite.roomName) ||
  testBadWords(invite.roomTopic ?? '') ||
  testBadWords(invite.senderName) ||
  testBadWords(invite.senderId) ||
  testBadWords(invite.reason || '');

/** How much an invite can be trusted: from someone you share rooms with, a stranger, or spam. */
export type InviteTrust = 'known' | 'unknown' | 'spam';

export const inviteTrust = (
  mx: MatrixClient,
  allRooms: string[],
  invite: InviteData
): InviteTrust => {
  if (hasBadWords(invite) || bannedInRooms(mx, allRooms, invite.senderId)) return 'spam';
  if (getCommonRooms(mx, allRooms, invite.senderId).length === 0) return 'unknown';
  return 'known';
};

/**
 * Joins an invited room; a direct chat invite is also added to the direct chats list. With
 * `onDirectFailure`, a failure to save that list after the join succeeded goes there instead
 * of failing the accept (the room is joined either way).
 */
export const acceptInvite = async (
  mx: MatrixClient,
  room: Room,
  onDirectFailure?: (error: unknown) => void
): Promise<void> => {
  const userId = mx.getSafeUserId();
  const dmUserId = isDirectInvite(room, userId) ? guessDmRoomUserId(room, userId) : undefined;

  await mx.joinRoom(room.roomId);
  if (dmUserId) {
    try {
      await addRoomIdToMDirect(mx, room.roomId, dmUserId);
    } catch (error) {
      if (!onDirectFailure) throw error;
      onDirectFailure(error);
    }
  }
};

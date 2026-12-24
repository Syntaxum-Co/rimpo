import i18n from 'i18next';
import {
  ClientEvent,
  EventType,
  HistoryVisibility,
  MatrixClient,
  MatrixError,
  Method,
  Room,
} from 'matrix-js-sdk';
import { Membership, StateEvent } from '../../../types/matrix/room';
import { CreateRoomAccess } from '../../components/create-room/types';
import { createRoom } from '../../components/create-room/utils';

/**
 * Messages to myself: an ordinary room whose only member is its owner, encrypted and by invitation
 * only. The account remembers which room it is, so every device opens the same one. Only the
 * room's ID is stored there, never what is in it.
 */
export const NOTES_ROOM_EVENT = 'com.rimpo.notes_room';
/** State event in the room itself, so it is found again if the account's pointer is lost. */
export const NOTES_MARKER_EVENT = 'com.rimpo.notes';
const VERSION = 1;
const MAX_ID_LENGTH = 255;

/** How long a room the server knows may take to arrive over sync. */
const SYNC_TIMEOUT_MS = 20_000;
/** By then the device that created a room has also said which one the account uses. */
const SETTLED_MS = 10 * 60_000;

type NotesRoomContent = { version: number; room_id: string };

/** The room the account points to. Another client may have written anything. */
export const parseNotesRoom = (content: unknown): string | undefined => {
  const { version, room_id: roomId } = (content ?? {}) as Partial<NotesRoomContent>;
  if (version !== VERSION || typeof roomId !== 'string') return undefined;
  return roomId.startsWith('!') && roomId.length <= MAX_ID_LENGTH ? roomId : undefined;
};

const isNewer = (content: unknown): boolean => {
  const version = (content as Partial<NotesRoomContent> | undefined)?.version;
  return typeof version === 'number' && version > VERSION;
};

const pointerContent = (mx: MatrixClient): unknown =>
  mx.getAccountData(NOTES_ROOM_EVENT as any)?.getContent();

/**
 * Whether a room is the person's own notes. With anyone else in it, or invited, it is an
 * ordinary room and is shown as one.
 */
export const isNotesRoom = (room: Room | null | undefined, me: string): boolean => {
  if (!room || room.getMyMembership() !== Membership.Join) return false;
  const state = room.currentState;
  const marker = state.getStateEvents(NOTES_MARKER_EVENT, '');
  if (marker?.getSender() !== me || typeof marker.getContent().version !== 'number') return false;
  if (state.getStateEvents(StateEvent.RoomCreate, '')?.getSender() !== me) return false;
  if (state.getStateEvents(StateEvent.RoomTombstone, '')) return false;
  if (!room.hasEncryptionStateEvent()) return false;
  // Members load on demand, so the server's counts are checked as well as the known members.
  if (room.getJoinedMemberCount() > 1 || room.getInvitedMemberCount() > 0) return false;
  return !state
    .getMembers()
    .some(
      ({ userId, membership }) =>
        userId !== me && (membership === Membership.Join || membership === Membership.Invite)
    );
};

/**
 * What the app calls that room everywhere, in its own language, whatever name it was created
 * with. Null leaves a room the name it has.
 */
export const notesRoomName = (mx: MatrixClient, roomId: string): string | null =>
  isNotesRoom(mx.getRoom(roomId), mx.getSafeUserId()) && i18n.exists('SelfChat.title')
    ? i18n.t('SelfChat.title')
    : null;

const createdAt = (room: Room): number =>
  room.currentState.getStateEvents(StateEvent.RoomCreate, '')?.getTs() ?? 0;

const ownNotesRooms = (mx: MatrixClient): Room[] =>
  mx.getRooms().filter((room) => isNotesRoom(room, mx.getSafeUserId()));

/** The account's room, or the oldest marked one when the account points nowhere useful. */
export const chooseNotesRoom = (mx: MatrixClient): string | undefined => {
  const pointed = parseNotesRoom(pointerContent(mx));
  if (pointed && isNotesRoom(mx.getRoom(pointed), mx.getSafeUserId())) return pointed;
  return ownNotesRooms(mx).sort(
    (a, b) => createdAt(a) - createdAt(b) || a.roomId.localeCompare(b.roomId)
  )[0]?.roomId;
};

const isJoined = (room: Room | null): boolean => room?.getMyMembership() === Membership.Join;

/** Waits for a room to arrive over sync: before that it can't be opened, nor encrypted for. */
const roomArrived = (
  mx: MatrixClient,
  roomId: string,
  ready: (room: Room | null) => boolean = isJoined
): Promise<void> =>
  new Promise((resolve, reject) => {
    const here = () => ready(mx.getRoom(roomId));
    if (here()) {
      resolve();
      return;
    }
    let timer = 0;
    const onSync = () => {
      if (!here()) return;
      window.clearTimeout(timer);
      mx.removeListener(ClientEvent.Sync, onSync);
      resolve();
    };
    timer = window.setTimeout(() => {
      mx.removeListener(ClientEvent.Sync, onSync);
      reject(new Error('The notes room did not arrive'));
    }, SYNC_TIMEOUT_MS);
    mx.on(ClientEvent.Sync, onSync);
  });

/**
 * The room the server has for this account. Asked directly, since the SDK answers from what has
 * synced, and another device may have created the room a moment ago.
 */
const notesRoomOnServer = async (mx: MatrixClient): Promise<string | undefined> => {
  let content: unknown;
  try {
    content = await mx.http.authedRequest(
      Method.Get,
      `/user/${encodeURIComponent(mx.getSafeUserId())}/account_data/${NOTES_ROOM_EVENT}`
    );
  } catch (error) {
    if ((error as MatrixError).errcode === 'M_NOT_FOUND') return undefined;
    throw error;
  }
  if (isNewer(content)) throw new Error('The notes room was set by a newer version');
  const roomId = parseNotesRoom(content);
  if (!roomId) return undefined;
  if (mx.getRoom(roomId)?.getMyMembership() !== Membership.Join) {
    const { joined_rooms: joined } = await mx.getJoinedRooms();
    // Left, or gone.
    if (!joined.includes(roomId)) return undefined;
    await roomArrived(mx, roomId);
  }
  return isNotesRoom(mx.getRoom(roomId), mx.getSafeUserId()) ? roomId : undefined;
};

const pointTo = (mx: MatrixClient, roomId: string) => {
  const content: NotesRoomContent = { version: VERSION, room_id: roomId };
  return mx.setAccountData(NOTES_ROOM_EVENT as any, content as any);
};

// Rooms this page created, which it may drop at once if another device's was kept.
const createdHere = new Set<string>();

const findOrCreate = async (mx: MatrixClient, name: string): Promise<string> => {
  const known = chooseNotesRoom(mx);
  // The usual case, and it works offline.
  if (known && known === parseNotesRoom(pointerContent(mx))) return known;

  let onServer: string | undefined;
  try {
    onServer = await notesRoomOnServer(mx);
  } catch (error) {
    if (known) return known;
    throw error;
  }
  if (onServer) return onServer;
  if (known) {
    await pointTo(mx, known);
    return known;
  }

  const roomId = await createRoom(mx, {
    access: CreateRoomAccess.Private,
    name,
    encryption: true,
    knock: false,
    // For one person, so no other server ever needs a copy.
    allowFederation: false,
    state: [
      { type: NOTES_MARKER_EVENT, state_key: '', content: { version: VERSION } },
      {
        type: StateEvent.RoomHistoryVisibility,
        state_key: '',
        content: { history_visibility: HistoryVisibility.Joined },
      },
    ],
  });
  createdHere.add(roomId);
  // Another device may have been doing the same. If both still write, the last one is kept and
  // `leaveSpareNotesRooms` removes the other.
  const other = await notesRoomOnServer(mx);
  if (other) return other;
  await pointTo(mx, roomId);
  // The room can arrive before its encryption event, and a note sent then would go in the clear.
  await roomArrived(
    mx,
    roomId,
    (room) => isJoined(room) && room?.hasEncryptionStateEvent() === true
  );
  // The other device may have had the last word meanwhile.
  return chooseNotesRoom(mx) ?? roomId;
};

let opening: Promise<string> | undefined;
/** The person's notes room, created the first time. Resolves once it can be written to. */
export const openNotesRoom = (mx: MatrixClient, name: string): Promise<string> => {
  opening ??= findOrCreate(mx, name).finally(() => {
    opening = undefined;
  });
  return opening;
};

const CONTENT_TYPES: string[] = [
  EventType.RoomMessage,
  EventType.RoomMessageEncrypted,
  EventType.Sticker,
];

/** Whether nothing was ever written in a room, as far as its whole history shows. */
const neverUsed = (room: Room): boolean => {
  const events = room.getLiveTimeline().getEvents();
  return (
    events.some((event) => event.getType() === EventType.RoomCreate) &&
    !events.some((event) => CONTENT_TYPES.includes(event.getType()))
  );
};

/**
 * Two devices that start it at the same moment create a room each. Leaves the one the
 * account did not keep, only if nothing was written in it. Tells `onLeave` before each goes.
 */
export const leaveSpareNotesRooms = async (
  mx: MatrixClient,
  onLeave?: (roomId: string) => void,
  now = Date.now()
): Promise<void> => {
  const kept = parseNotesRoom(pointerContent(mx));
  if (!kept || !isNotesRoom(mx.getRoom(kept), mx.getSafeUserId())) return;
  const spare = ownNotesRooms(mx).filter(
    (room) =>
      room.roomId !== kept &&
      neverUsed(room) &&
      (createdHere.has(room.roomId) || now - createdAt(room) > SETTLED_MS)
  );
  await Promise.allSettled(
    spare.map(({ roomId }) => {
      onLeave?.(roomId);
      return mx.leave(roomId);
    })
  );
};

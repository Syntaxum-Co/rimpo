import { atom } from 'jotai';
import { MatrixEvent, Room } from 'matrix-js-sdk';

/** The message being forwarded; the room's dialog or sheet is open while set. */
export const forwardMessageAtom = atom<{ room: Room; mEvent: MatrixEvent } | undefined>(undefined);

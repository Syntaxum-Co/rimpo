import { atom, useSetAtom } from 'jotai';
import { useEffect } from 'react';
import { ClientEvent, MatrixClient } from 'matrix-js-sdk';
import { chooseNotesRoom } from '../features/notes/notesRoom';

/** The person's notes room, while it exists and nobody else is in it. */
export const notesRoomIdAtom = atom<string | undefined>(undefined);

export const useBindNotesRoomAtom = (mx: MatrixClient) => {
  const setNotesRoomId = useSetAtom(notesRoomIdAtom);

  useEffect(() => {
    const update = () => setNotesRoomId(chooseNotesRoom(mx));
    update();
    // The account's choice, the room, its members and their count come in one sync, as separate
    // events in no useful order: they agree once it is over.
    mx.on(ClientEvent.Sync, update);
    return () => {
      mx.off(ClientEvent.Sync, update);
    };
  }, [mx, setNotesRoomId]);
};

import { ClientEvent, MatrixEvent } from 'matrix-js-sdk';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { getDirectRoomPath } from '../../pages/pathUtils';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { leaveSpareNotesRooms, NOTES_ROOM_EVENT, openNotesRoom } from './notesRoom';

export const useIsNotes = (roomId: string | undefined): boolean => {
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  return !!roomId && roomId === notesRoomId;
};

/** Finds the notes room, creating it the first time, under its name in the app's language. */
export const useNotesRoom = (): (() => Promise<string>) => {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  return useCallback(() => openNotesRoom(mx, t('SelfChat.title')), [mx, t]);
};

/** Opening the conversation with oneself from a row or a button, with what to show meanwhile. */
export const useOpenNotes = () => {
  const navigate = useNavigate();
  const alive = useAlive();
  const notesRoom = useNotesRoom();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  const open = useCallback(async () => {
    setOpening(true);
    setFailed(false);
    try {
      const roomId = await notesRoom();
      if (alive()) navigate(getDirectRoomPath(roomId));
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setOpening(false);
    }
  }, [alive, navigate, notesRoom]);

  return { open, opening, failed };
};

/**
 * Keeps one notes room: drops an unused second one, and moves an open screen along when the
 * room it shows becomes, or stops being, the notes.
 */
export function NotesRoomFeature() {
  const mx = useMatrixClient();
  const { i18n } = useTranslation();
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  const selectedRoomId = useSelectedRoom();
  const { navigateRoom } = useRoomNavigate();
  const previous = useRef(notesRoomId);
  const [dropped, setDropped] = useState<string[]>([]);

  useEffect(() => {
    const before = previous.current;
    previous.current = notesRoomId;
    if (!selectedRoomId || selectedRoomId === notesRoomId) return;
    if (selectedRoomId === before || dropped.includes(selectedRoomId)) {
      navigateRoom(notesRoomId ?? selectedRoomId, undefined, { replace: true });
    }
  }, [notesRoomId, dropped, selectedRoomId, navigateRoom]);

  // Its name follows the app's language, and is an ordinary room's once it stops being this one.
  useEffect(() => {
    const room = notesRoomId ? mx.getRoom(notesRoomId) : null;
    room?.recalculate();
    return () => room?.recalculate();
  }, [mx, notesRoomId, i18n.language]);

  // The spare room and the account's choice arrive in either order.
  useEffect(() => {
    const tidy = () => {
      leaveSpareNotesRooms(mx, (roomId) => setDropped((ids) => [...ids, roomId]));
    };
    const onAccountData = (event: MatrixEvent) => {
      if (event.getType() === NOTES_ROOM_EVENT) tidy();
    };
    tidy();
    mx.on(ClientEvent.AccountData, onAccountData);
    mx.on(ClientEvent.Room, tidy);
    return () => {
      mx.off(ClientEvent.AccountData, onAccountData);
      mx.off(ClientEvent.Room, tidy);
    };
  }, [mx]);

  return null;
}

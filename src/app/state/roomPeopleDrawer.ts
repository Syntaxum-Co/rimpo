import { atom, useAtom } from 'jotai';
import { useCallback } from 'react';
import {
  atomWithLocalStorage,
  getLocalStorageItem,
  setLocalStorageItem,
} from './utils/atomWithLocalStorage';

const OPEN_PEOPLE_DRAWERS = 'rimpoOpenPeopleDrawers';

// Room IDs where the member list was opened. Closed is the default for every room.
const openPeopleDrawersAtom = atomWithLocalStorage<string[]>(
  OPEN_PEOPLE_DRAWERS,
  (key) => {
    const value = getLocalStorageItem<unknown>(key, []);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  },
  (key, value) => setLocalStorageItem(key, value)
);

const toggleOpenPeopleDrawerAtom = atom(null, (get, set, roomId: string, open: boolean) => {
  const rooms = get(openPeopleDrawersAtom).filter((id) => id !== roomId);
  set(openPeopleDrawersAtom, open ? [...rooms, roomId] : rooms);
});

export const useRoomPeopleDrawer = (roomId: string): [boolean, (open: boolean) => void] => {
  const [openRooms] = useAtom(openPeopleDrawersAtom);
  const [, setOpen] = useAtom(toggleOpenPeopleDrawerAtom);
  const setRoomOpen = useCallback((open: boolean) => setOpen(roomId, open), [roomId, setOpen]);
  return [openRooms.includes(roomId), setRoomOpen];
};

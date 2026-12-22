import { atom, useAtom, useAtomValue } from 'jotai';
import { useCallback } from 'react';
import {
  atomWithLocalStorage,
  getLocalStorageItem,
  setLocalStorageItem,
} from './utils/atomWithLocalStorage';

export const ROOM_INFO_TABS = ['info', 'pinned', 'files', 'people'] as const;
export type RoomInfoTab = typeof ROOM_INFO_TABS[number];
type OpenPanel = { roomId: string; tab: RoomInfoTab };

const STORAGE_KEY = 'rimpoRoomInfoPanels';
const MAX_ROOMS = 100;
/** Narrower than this the panel covers the conversation, so it is not reopened by itself. */
const FLOATS_BELOW = 1200;

export const parseOpenPanels = (value: unknown): OpenPanel[] =>
  Array.isArray(value)
    ? value
        .filter(
          (item): item is OpenPanel =>
            typeof item?.roomId === 'string' && ROOM_INFO_TABS.includes(item?.tab)
        )
        .slice(-MAX_ROOMS)
    : [];

// Rooms where the panel was left open, and on which tab. Closed is the default.
const openPanelsAtom = atomWithLocalStorage<OpenPanel[]>(
  STORAGE_KEY,
  (key) =>
    window.innerWidth < FLOATS_BELOW ? [] : parseOpenPanels(getLocalStorageItem<unknown>(key, [])),
  (key, value) => setLocalStorageItem(key, value)
);

const setPanelAtom = atom(null, (get, set, roomId: string, tab: RoomInfoTab | undefined) => {
  const others = get(openPanelsAtom).filter((panel) => panel.roomId !== roomId);
  set(openPanelsAtom, tab ? [...others, { roomId, tab }].slice(-MAX_ROOMS) : others);
});

/** The open tab of a room's info panel, if it is open, and the way to change or close it. */
export const useRoomInfoPanel = (
  roomId: string
): [RoomInfoTab | undefined, (tab: RoomInfoTab | undefined) => void] => {
  const panels = useAtomValue(openPanelsAtom);
  const [, setPanel] = useAtom(setPanelAtom);
  const setTab = useCallback(
    (tab: RoomInfoTab | undefined) => setPanel(roomId, tab),
    [roomId, setPanel]
  );
  return [panels.find((panel) => panel.roomId === roomId)?.tab, setTab];
};

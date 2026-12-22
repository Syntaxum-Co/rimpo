import { useCallback, useMemo } from 'react';
import { atom, useAtom, useAtomValue } from 'jotai';
import { atomWithStorage } from 'jotai/utils';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../state/mDirectList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { entryKey, listEntries, resolveEntry, roomsInSpace, SpaceEntry } from './data/spaces';
import { useSpaceGraph } from './hooks/useSpaceGraph';
import type { PendingAsk } from './data/agents';
import type { ActivityFilter } from '../../../features/activity/data';
import { addRecentSearch, parseRecentSearches } from './data/search';

/**
 * Set by the Agents tab's "Ask in a room" just before it opens the room; the room screen opens
 * the request sheet for that agent once and clears it. In memory only: a reload forgets it.
 */
export const pendingAskAtom = atom<PendingAsk | undefined>(undefined);

/**
 * The Activity tab's chip. In memory, so it survives opening a mention and coming back (the
 * tab root remounts), and notification taps can choose it before they open the tab.
 */
export const activityFilterAtom = atom<ActivityFilter>('all');

/** The Conversations tab's space entry, stored as its `entryKey`. */
export const phoneEntryAtom = atomWithStorage<string | undefined>(
  'rimpo.phone.entry',
  undefined,
  undefined,
  // Read on first render so the list does not flash the fallback entry.
  { getOnInit: true }
);

export const parseEntryKey = (key: string | undefined): SpaceEntry | undefined => {
  if (key === 'other') return { kind: key };
  if (key?.startsWith('space:') && key.length > 'space:'.length) {
    return { kind: 'space', spaceId: key.slice('space:'.length) };
  }
  return undefined;
};

/**
 * The space entry Conversations shows: the saved one while it still exists, else the most
 * recently active space, else the rooms in no space. Choosing an entry saves it.
 */
export const usePhoneEntry = (): [SpaceEntry, (entry: SpaceEntry) => void] => {
  const mx = useMatrixClient();
  const graph = useSpaceGraph();
  const rooms = useAtomValue(allRoomsAtom);
  const directs = useAtomValue(mDirectAtom);
  const [saved, setSaved] = useAtom(phoneEntryAtom);

  const entry = useMemo(() => {
    const activity = (spaceId: string): number => {
      let latest = 0;
      roomsInSpace(spaceId, graph).forEach((id) => {
        latest = Math.max(latest, mx.getRoom(id)?.getLastActiveTimestamp() ?? 0);
      });
      return latest;
    };
    return resolveEntry(parseEntryKey(saved), listEntries(graph, rooms, directs), activity);
  }, [mx, graph, rooms, directs, saved]);

  const setEntry = useCallback((next: SpaceEntry) => setSaved(entryKey(next)), [setSaved]);
  return [entry, setEntry];
};

/**
 * The Search screen's last searches on this device (signing out clears local storage). Stored
 * as JSON and read back through `parseRecentSearches`, so a damaged value reads as none.
 */
const recentSearchesAtom = atomWithStorage<unknown>('rimpo.phone.recentSearches', [], undefined, {
  getOnInit: true,
});

export const useRecentSearches = (): {
  recent: string[];
  add: (term: string) => void;
  clear: () => void;
} => {
  const [stored, setStored] = useAtom(recentSearchesAtom);
  const recent = useMemo(() => parseRecentSearches(stored), [stored]);
  const add = useCallback(
    (term: string) =>
      setStored((previous: unknown) => addRecentSearch(parseRecentSearches(previous), term)),
    [setStored]
  );
  const clear = useCallback(() => setStored([]), [setStored]);
  return { recent, add, clear };
};

/**
 * Where the Search results were scrolled to, for the query they belong to, so coming back from
 * a result shows the same place. In memory only.
 */
export const searchScrollAtom = atom<{ query: string; top: number } | undefined>(undefined);

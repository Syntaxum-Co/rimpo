import { atom } from 'jotai';
import { atomFamily } from 'jotai/utils';
import type { NavFilter } from './navItems';

/** What each sidebar list (Rooms, Direct, a space) shows, kept while the app is open. */
export const navFilterAtomFamily = atomFamily((navId: string) => {
  const filterAtom = atom<NavFilter>('all');
  filterAtom.debugLabel = `navFilter/${navId}`;
  return filterAtom;
});

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import {
  AccountList,
  currentList,
  EventRef,
  listChangesVersion,
  watchListChanges,
} from './accountList';

/** One of the account's lists, kept up to date with the other devices. */
export const useAccountList = <T extends EventRef>(list: AccountList<T>): T[] => {
  const mx = useMatrixClient();
  const version = useSyncExternalStore(
    useCallback((listener) => watchListChanges(mx, listener), [mx]),
    () => listChangesVersion(mx)
  );
  // `version` says when to read it again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => currentList(mx, list), [mx, list, version]);
};

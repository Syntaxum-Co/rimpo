import { useMemo } from 'react';
import { useAccountData } from '../../hooks/useAccountData';
import { AccountList, EventRef, parseList } from './accountList';

/** One of the account's lists, kept up to date with the other devices. */
export const useAccountList = <T extends EventRef>(list: AccountList<T>): T[] => {
  const event = useAccountData(list.type);
  return useMemo(() => parseList(list, event?.getContent()), [list, event]);
};

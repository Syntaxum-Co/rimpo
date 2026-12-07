import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SyncState } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useSyncState } from '../../../../hooks/useSyncState';
import { ConnectionStatus, connectionStatus } from '../data/connection';

/** The sync connection, for the header: Cinny's strip stays on desktop. */
export const useConnectionStatus = (): ConnectionStatus | undefined => {
  const mx = useMatrixClient();
  const [state, setState] = useState<SyncState | null>(() => mx.getSyncState());
  useSyncState(
    mx,
    useCallback((current: SyncState) => setState(current), [])
  );
  return connectionStatus(state);
};

/** The header's connection text while not synced, translated. */
export const useConnectionLabel = (): string | undefined => {
  const { t } = useTranslation();
  const status = useConnectionStatus();
  if (status === 'connecting') return t('Phone.connection.connecting');
  if (status === 'offline') return t('Phone.connection.offline');
  return undefined;
};

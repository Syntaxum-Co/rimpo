import { useCallback, useEffect, useState } from 'react';
import { useKeyBackupStatusChange } from '../../hooks/useKeyBackup';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';

/**
 * Whether what is written here could become unreadable elsewhere: this device sends no keys to
 * the account's backup, because there is none or because the device is not verified. False until
 * that is known.
 */
export const useNotesKeyRisk = (): boolean => {
  const mx = useMatrixClient();
  const alive = useAlive();
  const [risk, setRisk] = useState(false);

  const check = useCallback(async () => {
    const crypto = mx.getCrypto();
    if (!crypto) return;
    let version = await crypto.getActiveSessionBackupVersion();
    if (!version) {
      // At startup the backup may only not have been looked at yet.
      await crypto.checkKeyBackupAndEnable();
      version = await crypto.getActiveSessionBackupVersion();
    }
    if (alive()) setRisk(!version);
  }, [mx, alive]);

  useEffect(() => {
    // Offline, nothing is known, so nothing is said.
    check().catch(() => undefined);
  }, [check]);
  useKeyBackupStatusChange(useCallback((enabled: boolean) => setRisk(!enabled), []));

  return risk;
};

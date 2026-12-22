import { MatrixClient, SyncState } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon, Spinner } from 'folds';
import classNames from 'classnames';
import { RiseIn } from '../../styles/Motion.css';
import { useSyncState } from '../../hooks/useSyncState';
import { Icons } from '../../icons';
import { noticeDelay, SyncNotice, syncNotice } from './syncNotice';
import * as css from './SyncStatus.css';

const NOTICE_TEXT: Record<SyncNotice, string> = {
  connecting: 'Desktop.connection.connecting',
  reconnecting: 'Desktop.connection.reconnecting',
  lost: 'Desktop.connection.lost',
};

type SyncStatusProps = {
  mx: MatrixClient;
};

/**
 * The connection to the server, while there is something to say: a slow connect after a delay,
 * a lost connection at once. It floats over the page, so nothing moves when it comes and goes.
 */
export function SyncStatus({ mx }: SyncStatusProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<SyncState | null>(() => mx.getSyncState());
  useSyncState(
    mx,
    useCallback((current: SyncState) => setState(current), [])
  );

  const notice = syncNotice(state);
  const [shown, setShown] = useState<SyncNotice>();
  useEffect(() => {
    if (!notice) {
      setShown(undefined);
      return undefined;
    }
    // Coming back from a lost connection, the status stays up until the catch-up is through.
    const timer = window.setTimeout(() => setShown(notice), noticeDelay(notice));
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice || !shown) return null;
  return (
    <div
      role="status"
      data-sync-status=""
      className={classNames(css.SyncStatus({ notice: shown }), RiseIn)}
    >
      {shown === 'connecting' ? (
        <Spinner variant="Secondary" size="100" />
      ) : (
        <Icon size="100" src={Icons.Warning} />
      )}
      <span>{t(NOTICE_TEXT[shown])}</span>
    </div>
  );
}

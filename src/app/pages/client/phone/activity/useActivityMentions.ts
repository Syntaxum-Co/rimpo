import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INotification } from 'matrix-js-sdk';
import { useInterval } from '../../../../hooks/useInterval';
import { useNotificationTimeline } from '../../inbox/notificationTimeline';

const PAGE_SIZE = 24;
// As on desktop: the list refreshes while it is scrolled to the top.
const REFRESH_MS = 7000;

export type ActivityMentions = {
  /** Highlighted notifications (mentions, replies, keywords) in joined rooms, newest first. */
  notifications: INotification[];
  status: 'loading' | 'ready' | 'error';
  hasMore: boolean;
  loadMore: () => void;
  reload: () => void;
  /** Whether the list is at its top, which keeps it refreshing. */
  setAtTop: (atTop: boolean) => void;
};

/**
 * The Activity tab's mentions: main's inbox notification timeline (`/notifications`, highlights
 * only), flattened for rows. It reloads when `revision` changes (a new mention came in, rooms
 * were joined) and every 7 s while at the top, and pages in more on demand.
 */
export const useActivityMentions = (revision: string): ActivityMentions => {
  const [timeline, loadTimeline, silentReload] = useNotificationTimeline(PAGE_SIZE, true);
  const [status, setStatus] = useState<ActivityMentions['status']>('loading');
  const [atTop, setAtTop] = useState(true);
  const loadingMore = useRef(false);
  const loaded = useRef(false);

  const reload = useCallback(() => {
    silentReload().then(
      () => {
        loaded.current = true;
        setStatus('ready');
      },
      () => {
        // A failed background refresh keeps the rows already shown.
        if (!loaded.current) setStatus('error');
      }
    );
  }, [silentReload]);

  const retry = useCallback(() => {
    setStatus('loading');
    reload();
  }, [reload]);

  useEffect(() => {
    reload();
  }, [reload, revision]);

  useInterval(reload, atTop ? REFRESH_MS : -1);

  const { nextToken } = timeline;
  const loadMore = useCallback(() => {
    if (!nextToken || loadingMore.current) return;
    loadingMore.current = true;
    loadTimeline(nextToken)
      .catch(() => undefined)
      .finally(() => {
        loadingMore.current = false;
      });
  }, [loadTimeline, nextToken]);

  const notifications = useMemo(
    () => timeline.groups.flatMap((group) => group.notifications),
    [timeline]
  );

  return {
    notifications,
    status,
    hasMore: !!nextToken,
    loadMore,
    reload: retry,
    setAtTop,
  };
};

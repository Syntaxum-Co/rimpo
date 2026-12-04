import { useCallback, useEffect, useRef, useState } from 'react';
import { INotification } from 'matrix-js-sdk';
import { useInterval } from '../../../../hooks/useInterval';
import { useNotificationTimeline } from '../../inbox/notificationTimeline';
import { stableNotifications } from '../data/activity';

const PAGE_SIZE = 24;
// As on desktop: the list refreshes while it is scrolled to the top.
const REFRESH_MS = 7000;

export type ActivityMentions = {
  /** Highlighted notifications (mentions, replies, keywords) in joined rooms, newest first. */
  notifications: INotification[];
  status: 'loading' | 'ready' | 'error';
  hasMore: boolean;
  /** New mentions came in while the list was scrolled down; it waits to replace the pages. */
  hasNew: boolean;
  loadMore: () => void;
  /** Reloads the first page (and clears `hasNew`); the caller scrolls to the top. */
  reload: () => void;
  /** Whether the list is at its top, which keeps it refreshing. */
  setAtTop: (atTop: boolean) => void;
};

/**
 * The Activity tab's mentions: main's inbox notification timeline (`/notifications`, highlights
 * only), flattened for rows. Like desktop, it only reloads the first page while the list is at
 * the top (every 7 s, and when `newMentions` goes up); scrolled down, it keeps the pages read
 * so far and flags `hasNew` instead. Rows that did not change keep their objects.
 */
export const useActivityMentions = (newMentions: number): ActivityMentions => {
  const [timeline, loadTimeline, silentReload] = useNotificationTimeline(PAGE_SIZE, true);
  const [status, setStatus] = useState<ActivityMentions['status']>('loading');
  const [atTop, setAtTopState] = useState(true);
  const [hasNew, setHasNew] = useState(false);
  const atTopRef = useRef(true);
  const loadingMore = useRef(false);
  const loaded = useRef(false);

  const refresh = useCallback(() => {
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
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // The first page, once.
  useEffect(() => {
    refreshRef.current();
  }, []);

  useEffect(() => {
    if (newMentions === 0) return;
    if (atTopRef.current) refreshRef.current();
    else setHasNew(true);
  }, [newMentions]);

  useInterval(refresh, atTop ? REFRESH_MS : -1);

  const reload = useCallback(() => {
    if (!loaded.current) setStatus('loading');
    setHasNew(false);
    refreshRef.current();
  }, []);

  const setAtTop = useCallback(
    (top: boolean) => {
      if (top === atTopRef.current) return;
      atTopRef.current = top;
      setAtTopState(top);
      if (top && hasNew) reload();
    },
    [hasNew, reload]
  );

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

  const flat = timeline.groups.flatMap((group) => group.notifications);
  const shown = useRef<INotification[]>([]);
  shown.current = stableNotifications(shown.current, flat);

  return {
    notifications: shown.current,
    status,
    hasMore: !!nextToken,
    hasNew,
    loadMore,
    reload,
    setAtTop,
  };
};

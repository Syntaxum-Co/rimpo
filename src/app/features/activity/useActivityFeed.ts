import { useCallback, useEffect, useRef, useState } from 'react';
import { INotification } from 'matrix-js-sdk';
import { useInterval } from '../../hooks/useInterval';
import { useNotificationTimeline } from '../../pages/client/inbox/notificationTimeline';
import { stableNotifications } from './data';

const PAGE_SIZE = 24;
// The list refreshes while it is scrolled to the top.
const REFRESH_MS = 7000;

export type ActivityFeed = {
  /** Notifications in joined rooms, newest first. */
  notifications: INotification[];
  status: 'loading' | 'ready' | 'error';
  hasMore: boolean;
  loadMore: () => void;
  /** Reloads the first page. */
  reload: () => void;
};

/**
 * The server's notification list (`/notifications`), flattened for rows: only what mentions
 * you, or everything. It reloads its first page while `live` (the list is at its top and the
 * feed is on screen), every 7 s and whenever `newMentions` goes up. Scrolled down it keeps the
 * pages read so far. Rows that did not change keep their objects.
 */
export const useActivityFeed = (
  onlyMentions: boolean,
  live: boolean,
  newMentions: number
): ActivityFeed => {
  const [timeline, loadTimeline, silentReload] = useNotificationTimeline(PAGE_SIZE, onlyMentions);
  const [status, setStatus] = useState<ActivityFeed['status']>('loading');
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

  // The first page once the feed is on screen, and again on each new mention.
  useEffect(() => {
    if (live) refreshRef.current();
  }, [live, newMentions]);

  useInterval(refresh, live ? REFRESH_MS : -1);

  const reload = useCallback(() => {
    if (!loaded.current) setStatus('loading');
    refreshRef.current();
  }, []);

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

  return { notifications: shown.current, status, hasMore: !!nextToken, loadMore, reload };
};

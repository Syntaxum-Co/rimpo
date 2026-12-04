import React, { UIEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { useAtom, useAtomValue } from 'jotai';
import { INotification } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { workspaceNavTheme } from '../../../../../colors.css';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { allInvitesAtom } from '../../../../state/room-list/inviteList';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { useIgnoredUsers } from '../../../../hooks/useIgnoredUsers';
import { getHomeSearchPath, getInboxPath } from '../../../pathUtils';
import { InviteData, inviteTrust, makeInviteData } from '../../inbox/inviteData';
import { BottomSheet, LargeHeader } from '../chrome';
import { activityFilterAtom } from '../state';
import {
  ACTIVITY_FILTERS,
  ActivityFilter,
  activityItems,
  inviteFailureKey,
  isUnreadMention,
  mentionedRooms,
  MentionKind,
  sortInvites,
} from '../data/activity';
import { isRoomMentioned } from '../data/conversations';
import { roomThreadPath } from '../data/roomInfo';
import { useSpaceGraph } from '../hooks/useSpaceGraph';
import { useRoomListRevision } from '../hooks/usePreview';
import { usePreviewLabels } from '../hooks/usePreviewLabels';
import { OwnAvatar } from '../conversations/TabHeaderMarks';
import { useRoomLabel } from '../hooks/useRoomLabel';
import { useMinuteNow } from '../hooks/useMinuteNow';
import * as listCss from '../conversations/conversations.css';
import { InviteAction, InviteRow, useInviterName } from './InviteRow';
import { markRoomsRead } from './markRoomsRead';
import { MentionRow } from './MentionRow';
import { useActivityMentions } from './useActivityMentions';
import * as css from './activity.css';

// Scrolled this close to the end, the next page of mentions loads.
const LOAD_MORE_PX = 600;
const AT_TOP_PX = 80;
const SNACKBAR_MS = 6000;

const EMPTY: Record<ActivityFilter, { icon: IconSrc; title: string; text: string }> = {
  all: {
    icon: Icons.Bell,
    title: 'Phone.activity.empty_all',
    text: 'Phone.activity.empty_all_hint',
  },
  mentions: {
    icon: Icons.Mention,
    title: 'Phone.activity.empty_mentions',
    text: 'Phone.activity.empty_mentions_hint',
  },
  invites: {
    icon: Icons.Mail,
    title: 'Phone.activity.empty_invites',
    text: 'Phone.activity.empty_invites_hint',
  },
};

const SKELETON_ROWS = 4;

const SECTION_LABEL = {
  invites: 'Phone.activity.section_invites',
  mentions: 'Phone.activity.section_mentions',
};

/** Pending invites as main's inbox reads them, newest first, with how far each is trusted. */
const useInvites = () => {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const inviteIds = useAtomValue(allInvitesAtom);
  const allRooms = useAtomValue(allRoomsAtom);
  return useMemo(() => {
    const invites = inviteIds
      .map((id) => mx.getRoom(id))
      .filter((room): room is NonNullable<typeof room> => !!room)
      .map((room) => makeInviteData(mx, room, authenticated));
    return sortInvites(invites).map((invite) => ({
      invite,
      trust: inviteTrust(mx, allRooms, invite),
    }));
  }, [mx, authenticated, inviteIds, allRooms]);
};

/** Joined rooms with unread mentions (spaces left out): what lights the tab's dot. */
const useMentionedRooms = (): string[] => {
  const graph = useSpaceGraph();
  const rooms = useAtomValue(allRoomsAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  return useMemo(
    () =>
      mentionedRooms(
        rooms.filter((id) => !graph.isSpace(id)),
        unread
      ),
    [graph, rooms, unread]
  );
};

/** Marks the rooms the dot counts as read, whole rooms included their threads. */
const useMarkAllRead = (roomIds: string[]) => {
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  return useCallback(() => markRoomsRead(mx, roomIds, hideActivity), [mx, roomIds, hideActivity]);
};

/** Counts the times `value` went up (new mentions), ignoring the times it went down. */
const useRisingCount = (value: number): number => {
  const previous = useRef(value);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (value > previous.current) setCount((n) => n + 1);
    previous.current = value;
  }, [value]);
  return count;
};

type ConfirmSheetProps = {
  invite?: InviteData;
  action: InviteAction;
  onClose: () => void;
};

const CONFIRM_COPY: Record<
  InviteAction,
  { title: string; text: string; button: string; busy: string }
> = {
  decline: {
    title: 'Phone.activity.decline_title',
    text: 'Phone.activity.decline_text',
    button: 'Phone.activity.decline',
    busy: 'Phone.activity.declining',
  },
  ignore: {
    title: 'Phone.activity.ignore_title',
    text: 'Phone.activity.ignore_text',
    button: 'Phone.activity.ignore',
    busy: 'Phone.activity.ignoring',
  },
};

/**
 * "Decline invite to X?" (it cannot be undone without a new invite), or "Ignore X?" for likely
 * spam: Cinny's ignore list, then the invite is declined. It cannot be dismissed while busy.
 */
function ConfirmSheet({ invite, action, onClose }: ConfirmSheetProps) {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const ignoredUsers = useIgnoredUsers();
  const inviterName = useInviterName();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Keeps the copy while the sheet slides out after `invite` is cleared.
  const last = useRef(invite);
  if (invite) last.current = invite;
  const shown = invite ?? last.current;
  const copy = CONFIRM_COPY[action];

  useEffect(() => {
    if (!invite) return;
    setBusy(false);
    setError(undefined);
  }, [invite]);

  const close = () => {
    if (!busy) onClose();
  };

  const confirm = async () => {
    if (busy || !shown) return;
    setBusy(true);
    setError(undefined);
    try {
      if (action === 'ignore' && !ignoredUsers.includes(shown.senderId)) {
        await mx.setIgnoredUsers([...ignoredUsers, shown.senderId]);
      }
      await mx.leave(shown.roomId);
      setBusy(false);
      onClose();
    } catch (failure) {
      setError(
        action === 'ignore'
          ? t('Phone.activity.error_ignore')
          : t(inviteFailureKey(failure, 'decline'))
      );
      setBusy(false);
    }
  };

  let name = '';
  if (shown) name = action === 'ignore' ? inviterName(shown) : shown.roomName;

  return (
    <BottomSheet open={!!invite} onClose={close} title={t(copy.title, { name })}>
      <div className={listCss.confirm}>
        <span>{t(copy.text)}</span>
        {error && (
          <span role="alert" className={listCss.error}>
            {error}
          </span>
        )}
        <div className={listCss.confirmActions}>
          <button type="button" className={listCss.flatButton} aria-disabled={busy} onClick={close}>
            {t('Phone.common.cancel')}
          </button>
          <button
            type="button"
            className={listCss.criticalButton}
            aria-disabled={busy}
            onClick={confirm}
          >
            {busy ? t(copy.busy) : t(copy.button)}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

function Empty({ filter }: { filter: ActivityFilter }) {
  const { t } = useTranslation();
  const { icon, title, text } = EMPTY[filter];
  return (
    <div className={css.empty}>
      <span className={css.emptyIcon}>
        <Icon src={icon} size="400" />
      </span>
      <h2 className={css.emptyTitle}>{t(title)}</h2>
      <span className={css.emptyText}>{t(text)}</span>
    </div>
  );
}

/** Placeholder rows in the v2 row shape while the first page of mentions loads. */
function SkeletonRows() {
  return (
    <div aria-hidden>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className={css.skeletonRow}>
          <span className={css.skeletonAvatar} />
          <span className={css.skeletonText}>
            <span className={css.skeletonLine} />
            <span className={css.skeletonLineShort} />
          </span>
        </div>
      ))}
    </div>
  );
}

type Joined = { roomId: string; name: string; space: boolean };

/**
 * The Activity tab: mentions and replies from main's inbox notifications, and pending invites
 * with Accept and Decline, under All / Mentions / Invites chips. It covers every space, like
 * the tab's coral dot. No FAB: the tab has no main action of its own.
 */
export function Activity() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { navigateRoom, navigateSpace, getRoomNavigatePath } = useRoomNavigate();
  const [filter, setFilter] = useAtom(activityFilterAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const labels = usePreviewLabels();
  const roomLabel = useRoomLabel();
  const now = useMinuteNow();
  // Invites and room names follow the room list; mention rows are memoized apart from it.
  useRoomListRevision();
  const listRef = useRef<HTMLDivElement>(null);

  const invites = useInvites();
  const mentioned = useMentionedRooms();
  // New mentions reload the list at the top, or offer "New mentions" when scrolled down.
  const highlights = mentioned.reduce((sum, id) => sum + (unread.get(id)?.highlight ?? 0), 0);
  const mentions = useActivityMentions(useRisingCount(highlights));
  const markAllRead = useMarkAllRead(mentioned);
  const [marking, setMarking] = useState(false);
  const [markFailed, setMarkFailed] = useState(false);
  const [confirming, setConfirming] = useState<{ invite: InviteData; action: InviteAction }>();
  const [confirmAction, setConfirmAction] = useState<InviteAction>('decline');
  const [spamOpen, setSpamOpen] = useState(false);
  const [joined, setJoined] = useState<Joined>();

  useEffect(() => {
    if (!joined) return undefined;
    const timer = window.setTimeout(() => setJoined(undefined), SNACKBAR_MS);
    return () => window.clearTimeout(timer);
  }, [joined]);

  const byEventId = useMemo(
    () => new Map(mentions.notifications.map((item) => [item.event.event_id, item])),
    [mentions.notifications]
  );
  const byRoomId = useMemo(
    () => new Map(invites.map((item) => [item.invite.roomId, item])),
    [invites]
  );
  const items = activityItems(
    filter,
    invites.filter(({ trust }) => trust !== 'spam').map(({ invite }) => invite.roomId),
    mentions.notifications.map((item) => item.event.event_id),
    {
      roomIds: invites.filter(({ trust }) => trust === 'spam').map(({ invite }) => invite.roomId),
      open: spamOpen,
    }
  );
  const mentionsPending = filter !== 'invites' && mentions.status === 'loading';
  const mentionsFailed = filter !== 'invites' && mentions.status === 'error';

  const openMention = useCallback(
    (notification: INotification, kind: MentionKind) => {
      const roomId = notification.room_id;
      if (kind.kind === 'thread' && kind.threadRootId !== notification.event.event_id) {
        navigate(roomThreadPath(getRoomNavigatePath(roomId), undefined, kind.threadRootId));
      } else {
        navigateRoom(roomId, notification.event.event_id);
      }
    },
    [navigate, navigateRoom, getRoomNavigatePath]
  );

  const handleMarkAll = async () => {
    if (marking) return;
    setMarking(true);
    setMarkFailed(false);
    try {
      await markAllRead();
    } catch {
      setMarkFailed(true);
    } finally {
      setMarking(false);
    }
  };

  const { loadMore, hasMore, setAtTop } = mentions;
  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    setAtTop(scrollTop < AT_TOP_PX);
    if (hasMore && scrollHeight - scrollTop - clientHeight < LOAD_MORE_PX) loadMore();
  };

  const showNewMentions = () => {
    listRef.current?.scrollTo({ top: 0 });
    mentions.setAtTop(true);
    mentions.reload();
  };

  const confirmInvite = useCallback((invite: InviteData, action: InviteAction) => {
    setConfirmAction(action);
    setConfirming({ invite, action });
  }, []);
  const closeConfirm = useCallback(() => setConfirming(undefined), []);
  const onAccepted = useCallback(
    (invite: InviteData) =>
      setJoined({ roomId: invite.roomId, name: invite.roomName, space: invite.isSpace }),
    []
  );

  const openJoined = () => {
    if (!joined) return;
    if (joined.space) navigateSpace(joined.roomId);
    else navigateRoom(joined.roomId);
  };

  return (
    <div className={listCss.screen}>
      <LargeHeader
        title={t('Phone.activity.title')}
        subtitle={t('Phone.activity.everywhere')}
        trailing={<OwnAvatar />}
        search={{
          placeholder: t('Phone.conversations.search'),
          onOpen: () => navigate(getHomeSearchPath()),
        }}
      />
      <div className={css.toolbar}>
        <div
          className={classNames(listCss.chips, css.toolbarChips)}
          role="group"
          aria-label={t('Phone.activity.filters')}
        >
          {ACTIVITY_FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={listCss.chip}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {t(label)}
              {key === 'invites' && invites.length > 0 && (
                <span data-count className={listCss.chipCount}>
                  {invites.length > 99 ? '99+' : invites.length}
                </span>
              )}
            </button>
          ))}
        </div>
        {filter !== 'invites' && mentioned.length > 0 && (
          <button
            type="button"
            className={css.markRead}
            aria-label={t('Phone.activity.mark_all_read')}
            aria-disabled={marking}
            onClick={handleMarkAll}
          >
            <Icon src={Icons.CheckTwice} size="300" />
          </button>
        )}
      </div>
      <div ref={listRef} className={css.list} onScroll={handleScroll} aria-busy={mentionsPending}>
        {mentions.hasNew && filter !== 'invites' && (
          <div className={css.newPillDock}>
            <button type="button" className={css.newPill} onClick={showNewMentions}>
              <Icon src={Icons.ChevronTop} size="100" />
              {t('Phone.activity.new_mentions')}
            </button>
          </div>
        )}
        {markFailed && (
          <div role="alert" className={css.notice}>
            <span className={css.noticeText}>{t('Phone.activity.error_mark_read')}</span>
          </div>
        )}
        {mentionsFailed && (
          <div role="alert" className={css.notice}>
            <span className={css.noticeText}>{t('Phone.activity.error_load')}</span>
            <button type="button" className={css.noticeAction} onClick={mentions.reload}>
              {t('Phone.common.try_again')}
            </button>
          </div>
        )}
        {items.length === 0 && !mentionsPending && !mentionsFailed && <Empty filter={filter} />}
        <div className={css.rows}>
          {items.map((item) => {
            if (item.kind === 'section') {
              return (
                <h2 key={`section-${item.section}`} className={css.sectionLabel}>
                  {t(SECTION_LABEL[item.section])}
                </h2>
              );
            }
            if (item.kind === 'spam') {
              return (
                <button
                  key="spam"
                  type="button"
                  className={css.spamRow}
                  aria-expanded={item.open}
                  onClick={() => setSpamOpen((open) => !open)}
                >
                  <span className={css.spamIcon}>
                    <Icon src={Icons.ShieldAlert} size="200" />
                  </span>
                  <span className={css.spamLabel}>
                    {t('Phone.activity.spam_row', { count: item.count })}
                  </span>
                  <Icon src={item.open ? Icons.ChevronTop : Icons.ChevronBottom} size="200" />
                </button>
              );
            }
            if (item.kind === 'invite') {
              const entry = byRoomId.get(item.roomId);
              if (!entry) return null;
              return (
                <InviteRow
                  key={item.roomId}
                  invite={entry.invite}
                  trust={entry.trust}
                  now={now}
                  onConfirm={confirmInvite}
                  onAccepted={onAccepted}
                />
              );
            }
            const notification = byEventId.get(item.eventId);
            if (!notification) return null;
            return (
              <MentionRow
                key={item.eventId}
                notification={notification}
                roomLabel={roomLabel(notification.room_id)}
                unread={isUnreadMention(
                  notification.read,
                  isRoomMentioned(unread, notification.room_id)
                )}
                now={now}
                labels={labels}
                onOpen={openMention}
              />
            );
          })}
        </div>
        {mentionsPending && <SkeletonRows />}
      </div>
      {joined && (
        <div role="status" className={classNames(workspaceNavTheme, css.snackbar)}>
          <span className={css.snackbarText}>
            {t('Phone.activity.joined', { name: joined.name })}
          </span>
          <button type="button" className={css.snackbarAction} onClick={openJoined}>
            {t('Phone.activity.open')}
          </button>
        </div>
      )}
      <ConfirmSheet
        invite={confirming?.invite}
        action={confirming?.action ?? confirmAction}
        onClose={closeConfirm}
      />
    </div>
  );
}

/**
 * Cinny's `/inbox/notifications/` and `/inbox/invites/` (notification taps, old links) on the
 * phone: the Activity tab on the matching chip.
 */
export function ActivityRedirect({ filter }: { filter: ActivityFilter }) {
  const navigate = useNavigate();
  const [, setFilter] = useAtom(activityFilterAtom);
  useEffect(() => {
    setFilter(filter);
    navigate(getInboxPath(), { replace: true });
  }, [filter, setFilter, navigate]);
  return null;
}

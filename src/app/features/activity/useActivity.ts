import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INotification } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { allRoomsAtom } from '../../state/room-list/roomList';
import { allInvitesAtom } from '../../state/room-list/inviteList';
import { JoinRequest, joinRequestKey, joinRequestsAtom } from '../../state/joinRequests';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import {
  InviteData,
  InviteTrust,
  inviteTrust,
  makeInviteData,
} from '../../pages/client/inbox/inviteData';
import { isRoomMentioned } from '../../pages/client/phone/data/conversations';
import { useSpaceGraph } from '../../pages/client/phone/hooks/useSpaceGraph';
import {
  ActivityFilter,
  ActivityItem,
  activityItems,
  activityUpdates,
  isUnreadMention,
  mentionedRooms,
  sortInvites,
} from './data';
import { dueRemindersAtom, upcomingRemindersAtom } from '../reminders/reminderAtoms';
import { Reminder, reminderKey } from '../reminders/reminderList';
import { markRoomsRead } from './markRoomsRead';
import { useActivityFeed } from './useActivityFeed';
import { SETTLE_MS, useLingering } from './useLingering';

/** What became of an invite answered here; its row stays a moment to say so. */
export type InviteOutcome = 'accepted' | 'declined';

export type ActivityInvite = {
  invite: InviteData;
  trust: InviteTrust;
  outcome?: InviteOutcome;
};

/** Pending invites, newest first, with how far each is trusted, and the ones just answered. */
const useInvites = (held?: string) => {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const inviteIds = useAtomValue(allInvitesAtom);
  const allRooms = useAtomValue(allRoomsAtom);
  const [answered, setAnswered] = useState<ActivityInvite[]>([]);

  const pending = useMemo(
    () =>
      inviteIds
        .map((id) => mx.getRoom(id))
        .filter((room): room is NonNullable<typeof room> => !!room)
        .map((room): ActivityInvite => {
          const invite = makeInviteData(mx, room, authenticated);
          return { invite, trust: inviteTrust(mx, allRooms, invite) };
        }),
    [mx, authenticated, inviteIds, allRooms]
  );

  const settle = useCallback((entry: ActivityInvite, outcome: InviteOutcome) => {
    setAnswered((list) => [
      ...list.filter(({ invite }) => invite.roomId !== entry.invite.roomId),
      { ...entry, outcome },
    ]);
  }, []);

  useEffect(() => {
    const leaving = answered.filter(({ invite }) => invite.roomId !== held);
    if (leaving.length === 0) return undefined;
    const timer = window.setTimeout(
      () => setAnswered((list) => list.filter((entry) => !leaving.includes(entry))),
      // Longer than a read mention: "Open" is offered on the row of a room just joined.
      SETTLE_MS * 2
    );
    return () => window.clearTimeout(timer);
  }, [answered, held]);

  const invites = useMemo(() => {
    const answeredIds = new Set(answered.map(({ invite }) => invite.roomId));
    const all = [...pending.filter(({ invite }) => !answeredIds.has(invite.roomId)), ...answered];
    const byRoom = new Map(all.map((entry) => [entry.invite.roomId, entry]));
    return sortInvites(all.map(({ invite }) => invite)).map(
      (invite) => byRoom.get(invite.roomId) as ActivityInvite
    );
  }, [pending, answered]);

  return { invites, pendingCount: pending.length, settle };
};

export type RequestOutcome = 'let_in' | 'declined';

export type ActivityRequest = { request: JoinRequest; outcome?: RequestOutcome };

/** Requests to join waiting for you, newest first, and for a moment the ones just answered. */
const useRequests = () => {
  const pending = useAtomValue(joinRequestsAtom);
  const [answered, setAnswered] = useState<ActivityRequest[]>([]);

  const settle = useCallback((entry: ActivityRequest, outcome: RequestOutcome) => {
    setAnswered((list) => [...list, { ...entry, outcome }]);
  }, []);
  useEffect(() => {
    if (answered.length === 0) return undefined;
    const timer = window.setTimeout(() => setAnswered([]), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [answered]);

  const requests = useMemo(() => {
    const byKey = new Map<string, ActivityRequest>(
      [...pending]
        .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))
        .map((request) => [joinRequestKey(request), { request }])
    );
    answered.forEach((entry) => byKey.set(joinRequestKey(entry.request), entry));
    return byKey;
  }, [pending, answered]);

  return { requests, pendingCount: pending.length, settle };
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

export type Activity = {
  items: ActivityItem[];
  notification: (eventId: string) => INotification | undefined;
  invite: (roomId: string) => ActivityInvite | undefined;
  request: (key: string) => ActivityRequest | undefined;
  reminder: (key: string) => Reminder | undefined;
  /** Whether you still have to read this row's message, or its room's newer ones. */
  isUnread: (notification: INotification, mention: boolean) => boolean;
  /** Invites and requests to join, not answered yet. */
  inviteCount: number;
  status: 'loading' | 'ready' | 'error';
  hasNew: boolean;
  reload: () => void;
  loadMore?: () => void;
  setAtTop: (atTop: boolean) => void;
  settleInvite: (entry: ActivityInvite, outcome: InviteOutcome) => void;
  settleRequest: (entry: ActivityRequest, outcome: RequestOutcome) => void;
  /** Marks whole rooms as read, their threads included. */
  markRead: (roomIds: string[]) => Promise<void>;
  /** The rooms "Mark all as read" clears: what lights the tab's dot. */
  mentionedRoomIds: string[];
  spamOpen: boolean;
  toggleSpam: () => void;
  toggleUpcoming: () => void;
};

/**
 * Everything the Activity list shows, on both platforms: "Needs you" (due reminders, invites and
 * unread mentions) and "Updates" (what else notified you), newest first in each group. `held` is the
 * event or room open beside the list; its row stays put while it is being read.
 */
export const useActivity = (filter: ActivityFilter, held?: string): Activity => {
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const graph = useSpaceGraph();
  const rooms = useAtomValue(allRoomsAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const mentionedRoomIds = useMemo(
    () =>
      mentionedRooms(
        rooms.filter((id) => !graph.isSpace(id)),
        unread
      ),
    [graph, rooms, unread]
  );
  const { invites, pendingCount, settle } = useInvites(held);
  const { requests, pendingCount: requestCount, settle: settleRequest } = useRequests();
  const dueReminders = useAtomValue(dueRemindersAtom);
  const upcomingReminders = useAtomValue(upcomingRemindersAtom);
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [spamOpen, setSpamOpen] = useState(false);
  const [atTop, setAtTopState] = useState(true);
  const [seenMentions, setSeenMentions] = useState(0);

  const highlights = mentionedRoomIds.reduce(
    (sum, id) => sum + (unread.get(id)?.highlight ?? 0),
    0
  );
  const newMentions = useRisingCount(highlights);
  useEffect(() => {
    if (atTop) setSeenMentions(newMentions);
  }, [atTop, newMentions]);

  const mentionFeed = useActivityFeed(true, atTop && filter !== 'invites', newMentions);
  const wholeFeed = useActivityFeed(false, atTop && filter === 'all', newMentions);
  const feed = filter === 'all' ? wholeFeed : mentionFeed;

  const isUnread = useCallback(
    (notification: INotification, mention: boolean) =>
      mention
        ? isUnreadMention(notification.read, isRoomMentioned(unread, notification.room_id))
        : !notification.read && unread.has(notification.room_id),
    [unread]
  );

  const unreadMentions = mentionFeed.notifications
    .filter((item) => isUnread(item, true))
    .map((item) => item.event.event_id);
  const lingering = useLingering(unreadMentions, held);
  const unreadSet = new Set(unreadMentions);
  const needsYou = mentionFeed.notifications
    .map((item) => item.event.event_id)
    .filter((id) => unreadSet.has(id) || lingering.has(id));

  const byEventId = useMemo(
    () =>
      new Map(
        [...wholeFeed.notifications, ...mentionFeed.notifications].map((item) => [
          item.event.event_id,
          item,
        ])
      ),
    [wholeFeed.notifications, mentionFeed.notifications]
  );
  const byRoomId = useMemo(
    () => new Map(invites.map((entry) => [entry.invite.roomId, entry])),
    [invites]
  );

  const roomIds = (spam: boolean) =>
    invites.filter(({ trust }) => (trust === 'spam') === spam).map(({ invite }) => invite.roomId);

  return {
    items: activityItems(filter, {
      reminders: dueReminders.map(reminderKey),
      upcoming: { keys: upcomingReminders.map(reminderKey), open: upcomingOpen },
      requests: Array.from(requests.keys()),
      invites: roomIds(false),
      mentions: needsYou,
      updates: activityUpdates(feed.notifications, new Set(needsYou)),
      spam: { roomIds: roomIds(true), open: spamOpen },
    }),
    notification: (eventId) => byEventId.get(eventId),
    invite: (roomId) => byRoomId.get(roomId),
    request: (key) => requests.get(key),
    reminder: (key) =>
      [...dueReminders, ...upcomingReminders].find((item) => reminderKey(item) === key),
    isUnread,
    inviteCount: pendingCount + requestCount,
    status: filter === 'invites' ? 'ready' : feed.status,
    hasNew: filter !== 'invites' && newMentions > seenMentions,
    reload: () => {
      mentionFeed.reload();
      if (filter === 'all') wholeFeed.reload();
    },
    loadMore: filter !== 'invites' && feed.hasMore ? feed.loadMore : undefined,
    setAtTop: setAtTopState,
    settleInvite: settle,
    settleRequest,
    markRead: useCallback(
      (ids: string[]) => markRoomsRead(mx, ids, hideActivity),
      [mx, hideActivity]
    ),
    mentionedRoomIds,
    spamOpen,
    toggleSpam: () => setSpamOpen((open) => !open),
    toggleUpcoming: () => setUpcomingOpen((open) => !open),
  };
};

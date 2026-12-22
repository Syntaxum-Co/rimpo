import React, { KeyboardEvent, UIEvent, useCallback, useRef, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { EmptyState, Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useAgentIds } from '../../pages/client/phone/hooks/useAgentIds';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useRoomListRevision } from '../../pages/client/phone/hooks/usePreview';
import { usePreviewLabels } from '../../pages/client/phone/hooks/usePreviewLabels';
import type { InviteData } from '../../pages/client/inbox/inviteData';
import { FadeIn } from '../../styles/Motion.css';
import { ACTIVITY_FILTERS, ActivityFilter, MentionKind, OpenedMessage } from './data';
import { InviteRow } from './InviteRow';
import { JoinRequestRow } from './JoinRequestRow';
import { MessageRow } from './MessageRow';
import { ReminderRow } from './ReminderRow';
import type { Activity } from './useActivity';
import * as css from './activity.css';

// Scrolled this close to the end, the next page loads.
const LOAD_MORE_PX = 600;
const AT_TOP_PX = 80;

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

/** Up, Down, Home and End move between the rows; Enter opens the focused one, as any button. */
const handleKeys = (event: KeyboardEvent<HTMLDivElement>) => {
  const { key, currentTarget } = event;
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return;
  const rows = Array.from(currentTarget.querySelectorAll<HTMLElement>('[data-activity-row]'));
  if (rows.length === 0) return;
  event.preventDefault();
  const index = rows.findIndex((row) => row.parentElement?.contains(document.activeElement));
  let next = index + (key === 'ArrowDown' ? 1 : -1);
  if (key === 'Home') next = 0;
  if (key === 'End') next = rows.length - 1;
  rows[Math.min(Math.max(next, 0), rows.length - 1)].focus();
};

type ActivityListProps = {
  activity: Activity;
  filter: ActivityFilter;
  onFilter: (filter: ActivityFilter) => void;
  /** Phones: 48 dp targets, and invites are answered in the row only. */
  touch?: boolean;
  /** The event, or the invited room, open beside the list. */
  selected?: string;
  onOpen: (message: OpenedMessage, kind: MentionKind) => void;
  onSelectInvite?: (roomId: string) => void;
  onOpenJoined: (invite: InviteData) => void;
};

/**
 * What asks something of you, and what else happened, in one list for both platforms. Every
 * item can be settled where it is: an invite answered, a message marked as read.
 */
export function ActivityList({
  activity,
  filter,
  onFilter,
  touch,
  selected,
  onOpen,
  onSelectInvite,
  onOpenJoined,
}: ActivityListProps) {
  const { t } = useTranslation();
  const labels = usePreviewLabels();
  const agentIds = useAgentIds();
  const now = useMinuteNow();
  // Room names follow the room list; message rows are memoized apart from it.
  useRoomListRevision();
  const listRef = useRef<HTMLDivElement>(null);
  const [marking, setMarking] = useState(false);
  const [markFailed, setMarkFailed] = useState(false);

  const { items, inviteCount, mentionedRoomIds, status, loadMore, setAtTop, markRead } = activity;

  const markAll = async () => {
    if (marking) return;
    setMarking(true);
    setMarkFailed(false);
    try {
      await markRead(mentionedRoomIds);
    } catch {
      setMarkFailed(true);
    } finally {
      setMarking(false);
    }
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    setAtTop(scrollTop < AT_TOP_PX);
    if (loadMore && scrollHeight - scrollTop - clientHeight < LOAD_MORE_PX) loadMore();
  };

  const showNew = useCallback(() => listRef.current?.scrollTo({ top: 0 }), []);

  const { icon, title, text } = EMPTY[filter];

  return (
    <div className={classNames(css.root, touch && css.touch)}>
      <div className={css.toolbar}>
        <div className={css.filters} role="group" aria-label={t('Phone.activity.filters')}>
          {ACTIVITY_FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={css.filter}
              aria-pressed={filter === key}
              onClick={() => onFilter(key)}
            >
              {t(label)}
              {key === 'invites' && inviteCount > 0 && (
                <span data-count className={css.count}>
                  {inviteCount > 99 ? '99+' : inviteCount}
                </span>
              )}
            </button>
          ))}
        </div>
        {filter !== 'invites' && mentionedRoomIds.length > 0 && (
          <button
            type="button"
            className={css.markAll}
            aria-label={t('Phone.activity.mark_all_read')}
            title={t('Phone.activity.mark_all_read')}
            aria-disabled={marking}
            onClick={markAll}
          >
            <Icon src={Icons.CheckTwice} size={touch ? '300' : '200'} />
          </button>
        )}
      </div>
      {/* The rows are the controls; the arrows only move between them. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={listRef}
        className={css.list}
        onScroll={handleScroll}
        onKeyDown={handleKeys}
        aria-busy={status === 'loading'}
      >
        {activity.hasNew && (
          <div className={css.newDock}>
            <button type="button" className={css.newButton} onClick={showNew}>
              <Icon src={Icons.ChevronTop} size="100" />
              {t('Phone.activity.new_mentions')}
            </button>
          </div>
        )}
        {markFailed && <Notice>{t('Phone.activity.error_mark_read')}</Notice>}
        {status === 'error' && (
          <Notice
            action={
              <button type="button" className={textButton} onClick={activity.reload}>
                {t('Phone.common.try_again')}
              </button>
            }
          >
            {t('Pages.activity.error_load')}
          </Notice>
        )}
        {items.length === 0 && status === 'ready' && (
          <EmptyState icon={icon} title={t(title)} text={t(text)} />
        )}
        <div key={filter} className={FadeIn}>
          {items.map((item) => {
            if (item.kind === 'section') {
              let label = t('Pages.activity.needs_you');
              if (item.section === 'updates') {
                label =
                  filter === 'mentions' ? t('Pages.activity.earlier') : t('Pages.activity.updates');
              }
              return (
                <h2 key={item.section} className={css.section}>
                  {label}
                </h2>
              );
            }
            if (item.kind === 'clear') {
              return (
                <p key="clear" className={css.clear}>
                  {t('Pages.activity.clear')}
                </p>
              );
            }
            if (item.kind === 'spam') {
              return (
                <button
                  key="spam"
                  type="button"
                  className={css.spamRow}
                  aria-expanded={item.open}
                  onClick={activity.toggleSpam}
                >
                  <Icon src={Icons.ShieldAlert} size="100" />
                  <span className={css.spamLabel}>
                    {t('Phone.activity.spam_row', { count: item.count })}
                  </span>
                  <Icon src={item.open ? Icons.ChevronTop : Icons.ChevronBottom} size="100" />
                </button>
              );
            }
            if (item.kind === 'upcoming') {
              return (
                <button
                  key="upcoming"
                  type="button"
                  className={css.spamRow}
                  aria-expanded={item.open}
                  onClick={activity.toggleUpcoming}
                >
                  <Icon src={Icons.Alarm} size="100" />
                  <span className={css.spamLabel}>
                    {t('Reminders.upcoming', { count: item.count })}
                  </span>
                  <Icon src={item.open ? Icons.ChevronTop : Icons.ChevronBottom} size="100" />
                </button>
              );
            }
            if (item.kind === 'reminder') {
              const reminder = activity.reminder(item.key);
              if (!reminder) return null;
              return (
                <ReminderRow
                  key={item.key}
                  reminder={reminder}
                  upcoming={item.upcoming}
                  now={now}
                  selected={selected === reminder.event_id}
                  onOpen={onOpen}
                />
              );
            }
            if (item.kind === 'request') {
              const entry = activity.request(item.key);
              if (!entry) return null;
              return (
                <JoinRequestRow
                  key={item.key}
                  entry={entry}
                  now={now}
                  onSettled={activity.settleRequest}
                />
              );
            }
            if (item.kind === 'invite') {
              const entry = activity.invite(item.roomId);
              if (!entry) return null;
              return (
                <InviteRow
                  key={item.roomId}
                  entry={entry}
                  now={now}
                  selected={selected === item.roomId}
                  onSelect={onSelectInvite}
                  onSettled={activity.settleInvite}
                  onOpenJoined={onOpenJoined}
                />
              );
            }
            const notification = activity.notification(item.eventId);
            if (!notification) return null;
            const mention = item.kind === 'mention';
            return (
              <MessageRow
                key={item.eventId}
                notification={notification}
                mention={mention}
                count={item.kind === 'update' ? item.count : undefined}
                unread={activity.isUnread(notification, mention)}
                selected={selected === item.eventId}
                agent={agentIds.includes(notification.event.sender)}
                now={now}
                labels={labels}
                onOpen={onOpen}
                onMarkRead={markRead}
              />
            );
          })}
        </div>
        {status === 'loading' && <SkeletonRows avatar="person" />}
      </div>
    </div>
  );
}

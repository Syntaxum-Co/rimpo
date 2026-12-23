import React, { ReactNode, useCallback, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useRoomMembers } from '../../../../hooks/useRoomMembers';
import { useSpaceOptionally } from '../../../../hooks/useSpace';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useRoomPinnedEvents } from '../../../../hooks/useRoomPinnedEvents';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useOpenUserRoomProfile } from '../../../../state/hooks/userRoomProfile';
import {
  getCanonicalAliasOrRoomId,
  getMxIdLocalPart,
  mxcUrlToHttp,
} from '../../../../utils/matrix';
import {
  getDirectRoomAvatarUrl,
  getMemberAvatarMxc,
  getMemberDisplayName,
  getRoomAvatarUrl,
} from '../../../../utils/room';
import { bytesToSize, nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { haptic } from '../../../../plugins/android/ui';
import {
  getHomePath,
  getHomeSearchPath,
  getSpaceSearchPath,
  withSearchParam,
} from '../../../pathUtils';
import { _SearchPathSearchParams } from '../../../paths';
import { fileIcon, fileName, fileSize } from '../../../../features/room/info/roomFiles';
import { useFavorite } from '../../../../features/room/info/useFavorite';
import { useCopied } from '../../../../features/room/info/useCopied';
import { useRoomAccessFacts } from '../../../../features/room/info/useRoomAccessFacts';
import { useRoomFiles } from '../../../../features/room/info/useRoomFiles';
import { useRoomOrigin } from '../../../../features/room/info/useRoomOrigin';
import {
  afterLayersClose,
  BottomSheet,
  EmptyState,
  ListRow,
  Notice,
  SkeletonRows,
  TopAppBar,
} from '../chrome';
import { ConversationFace, PhoneAvatar } from '../chrome/PhoneAvatar';
import * as listCss from '../conversations/conversations.css';
import { RoomNotificationMode } from '../../../../hooks/useRoomsNotificationPreferences';
import { RoomNotificationsSheet, useRoomNotificationMode } from './RoomNotificationsSheet';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { roomSettingsPath } from '../data/roomInfo';
import { InviteSheet } from './InviteSheet';
import { PinnedSheet } from './PinnedSheet';
import { useRipple } from '../chrome/ripple';
import { rippleHost } from '../chrome/chrome.css';
import * as css from './room.css';

const MEMBERS_SHOWN = 8;
const FILES_SHOWN = 5;
/** One of the facts, which a tap copies. */
function CopyFact({ label, text }: { label: string; text: string }) {
  const { t } = useTranslation();
  const [copied, copy] = useCopied(text);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      className={classNames(css.copyFact, rippleHost)}
      onPointerDown={onPointerDown}
      onClick={() => {
        haptic('tick');
        copy();
      }}
    >
      <span className={css.copyFactText}>
        <span className={css.accessLabel} aria-live="polite">
          {copied ? t('Phone.settings.copied') : label}
        </span>
        <span className={css.accessText}>{text}</span>
      </span>
      <Icon className={css.copyFactIcon} size="100" src={copied ? Icons.Check : Icons.Copy} />
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={css.group} aria-label={title}>
      <h2 className={css.groupTitle}>{title}</h2>
      {children}
    </section>
  );
}

function RowIcon({ src }: { src: IconSrc }) {
  return (
    <span className={listCss.sheetIcon}>
      <Icon src={src} size="200" />
    </span>
  );
}

function QuickAction({
  icon,
  label,
  pressed,
  onClick,
}: {
  icon: IconSrc;
  label: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={css.quickAction} aria-pressed={pressed} onClick={onClick}>
      <Icon size="200" src={icon} filled={pressed} />
      <span>{label}</span>
    </button>
  );
}

/** The room's files, a page of them at a time; a tap opens the message in the room. */
function RoomFiles({
  room,
  onOpen,
}: {
  room: Room;
  onOpen: (roomId: string, eventId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { files, loading, failed, hasMore, loadMore } = useRoomFiles(room);
  const [shown, setShown] = useState(FILES_SHOWN);
  const date = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }),
    [i18n.language]
  );
  const showMore = () => {
    if (files.length < shown + FILES_SHOWN && hasMore) loadMore();
    setShown((count) => count + FILES_SHOWN * 2);
  };
  if (files.length === 0 && loading) return <SkeletonRows count={2} avatar="room" />;
  if (files.length === 0 && !failed && !hasMore) {
    return (
      <EmptyState
        compact
        icon={Icons.File}
        title={t('Phone.roomInfo.no_files_title')}
        text={t('Room.info.no_files')}
      />
    );
  }
  let more = t('Room.info.files_more');
  if (failed) more = t('Room.info.retry');
  if (loading) more = t('Room.info.loading');
  return (
    <>
      {files.slice(0, shown).map((file) => {
        const content = file.getContent();
        const size = fileSize(content);
        const facts = [
          getMemberDisplayName(room, file.getSender() ?? ''),
          size && bytesToSize(size),
          date.format(file.getTs()),
        ];
        return (
          <ListRow
            key={file.getId()}
            height={56}
            leading={<RowIcon src={fileIcon(content)} />}
            title={fileName(content) ?? t('Room.info.file')}
            subtitle={facts.filter(Boolean).join(' · ')}
            onClick={() => onOpen(room.roomId, file.getId() ?? '')}
          />
        );
      })}
      {failed && <Notice>{t('Room.info.files_failed')}</Notice>}
      {(files.length > shown || hasMore || failed) && (
        <button
          type="button"
          className={css.moreButton}
          aria-disabled={loading || undefined}
          onClick={() => !loading && (failed ? loadMore() : showMore())}
        >
          {more}
        </button>
      )}
    </>
  );
}

/** Room info: a pushed screen with the room's header and grouped lists. */
export function RoomInfo() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const notes = useIsNotes(room.roomId);
  const roomName = useRoomName(room);
  const name = notes ? t('Notes.title') : roomName;
  const topic = useRoomTopic(room);
  const back = usePhoneBack();
  const members = useRoomMembers(mx, room.roomId);
  const origin = useRoomOrigin(room);
  const { favorite, toggleFavorite } = useFavorite(room);
  const [favoriteFailed, setFavoriteFailed] = useState(false);
  const mode = useRoomNotificationMode(room.roomId);
  const [showAll, setShowAll] = useState(false);
  const { pathname } = useLocation();
  const space = useSpaceOptionally();
  const { navigateRoom } = useRoomNavigate();
  const openProfile = useOpenUserRoomProfile();
  const pinned = useRoomPinnedEvents(room);
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const canInvite = !notes && permissions.action('invite', mx.getSafeUserId());
  const [sheet, setSheet] = useState<'notifications' | 'leave' | 'invite' | 'pinned'>();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string>();
  const closeSheet = useCallback(() => setSheet(undefined), []);

  const joined = useMemo(
    () =>
      members
        .filter((member) => member.membership === 'join')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [members]
  );
  const shownMembers = showAll ? joined : joined.slice(0, MEMBERS_SHOWN);

  const avatarSrc = direct
    ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
    : getRoomAvatarUrl(mx, room, 96, authenticated);

  const access = useRoomAccessFacts(room, members, direct && joined.length <= 2 ? name : undefined);
  const handleSearch = () => {
    const params: _SearchPathSearchParams = { rooms: room.roomId };
    const path = space
      ? getSpaceSearchPath(getCanonicalAliasOrRoomId(mx, space.roomId))
      : getHomeSearchPath();
    navigate(withSearchParam(path, params));
  };

  // The message opens in Room info's place, so back from it returns to the room.
  const handleOpen = (roomId: string, eventId: string) => {
    setSheet(undefined);
    afterLayersClose(() => navigateRoom(roomId, eventId, { replace: true }));
  };

  const handleLeave = async () => {
    if (leaving) return;
    haptic('confirm');
    setLeaving(true);
    setError(undefined);
    try {
      await mx.leave(room.roomId);
      // Close the sheet first so its entry is gone, then put Conversations in place of Room
      // info. How deep the room sits in history is unknown (deep links, sheets), so no -n.
      setSheet(undefined);
      afterLayersClose(() => navigate(getHomePath(), { replace: true }));
    } catch {
      setError(t('Phone.common.error_leave'));
      setLeaving(false);
    }
  };

  return (
    <div className={css.screen}>
      <TopAppBar title={t('Phone.room.info')} onBack={back} />
      <div className={css.info}>
        <div className={css.infoHeader}>
          <PhoneAvatar size={48} shape={direct ? 'circle' : 'square'}>
            <ConversationFace
              roomId={room.roomId}
              name={name}
              src={avatarSrc}
              userId={direct ? room.guessDMUserId() : undefined}
            />
          </PhoneAvatar>
          <p className={css.infoName}>{name}</p>
          {topic && <span className={css.infoTopic}>{topic}</span>}
          {origin && <span className={css.infoOrigin}>{origin}</span>}
        </div>

        {!notes && (
          <div className={css.quickActions}>
            <QuickAction
              icon={Icons.Star}
              label={t('Room.info.favorite')}
              pressed={favorite}
              onClick={() => {
                haptic('tick');
                setFavoriteFailed(false);
                toggleFavorite().catch(() => setFavoriteFailed(true));
              }}
            />
            <QuickAction
              icon={mode === RoomNotificationMode.Mute ? Icons.BellOff : Icons.Bell}
              label={t('Phone.notifications.title')}
              onClick={() => setSheet('notifications')}
            />
            {canInvite && (
              <QuickAction
                icon={Icons.UserPlus}
                label={t('Room.info.invite')}
                onClick={() => setSheet('invite')}
              />
            )}
            <QuickAction icon={Icons.Search} label={t('Room.info.search')} onClick={handleSearch} />
          </div>
        )}
        {favoriteFailed && <Notice>{t('Phone.roomActions.error_favorite')}</Notice>}

        <Group title={t('Room.info.access')}>
          <div className={css.access}>
            <p className={css.accessSummary}>
              <Icon size="200" src={access.icon} />
              <span>{access.summary}</span>
            </p>
            <dl className={css.accessFacts}>
              {access.rows.map(({ label, text }) => (
                <div key={label}>
                  <dt className={css.accessLabel}>{label}</dt>
                  <dd className={css.accessText}>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <CopyFact label={t('Pages.manage.room_id')} text={room.roomId} />
        </Group>

        <Group title={t('Room.info.tab_pinned')}>
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Pin} />}
            title={t('Phone.roomInfo.pinned_count', { count: pinned.length })}
            onClick={() => setSheet('pinned')}
          />
        </Group>

        <Group title={t('Room.info.tab_files')}>
          <RoomFiles room={room} onOpen={handleOpen} />
        </Group>

        {!notes && (
          <>
            <Group title={t('Room.info.tab_people')}>
              {shownMembers.map((member) => {
                const mxc = getMemberAvatarMxc(room, member.userId);
                const displayName =
                  getMemberDisplayName(room, member.userId) ??
                  getMxIdLocalPart(member.userId) ??
                  member.userId;
                return (
                  <ListRow
                    key={member.userId}
                    height={56}
                    leading={
                      <PhoneAvatar size={32} shape="circle">
                        <UserAvatar
                          userId={member.userId}
                          src={
                            mxc
                              ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined
                              : undefined
                          }
                          renderFallback={() => nameInitials(displayName)}
                        />
                      </PhoneAvatar>
                    }
                    title={displayName}
                    subtitle={member.userId}
                    onClick={() =>
                      openProfile(room.roomId, space?.roomId, member.userId, new DOMRect())
                    }
                  />
                );
              })}
              {joined.length > MEMBERS_SHOWN && (
                <button
                  type="button"
                  className={css.moreButton}
                  onClick={() => setShowAll((all) => !all)}
                >
                  {showAll
                    ? t('Phone.roomInfo.show_fewer')
                    : t('Phone.roomInfo.show_all', { count: joined.length })}
                </button>
              )}
            </Group>

            <section className={css.group}>
              <ListRow
                height={56}
                leading={<RowIcon src={Icons.Setting} />}
                title={t('Phone.roomSettings.title')}
                subtitle={t('Phone.roomInfo.settings_text')}
                onClick={() => navigate(roomSettingsPath(pathname))}
              />
              <ListRow
                height={56}
                critical
                leading={<RowIcon src={Icons.LogOut} />}
                title={t('Phone.roomInfo.leave')}
                onClick={() => {
                  setError(undefined);
                  setSheet('leave');
                }}
              />
            </section>
          </>
        )}
      </div>

      {canInvite && <InviteSheet room={room} open={sheet === 'invite'} onClose={closeSheet} />}
      <PinnedSheet room={room} open={sheet === 'pinned'} onClose={closeSheet} onOpen={handleOpen} />
      <RoomNotificationsSheet
        roomId={room.roomId}
        open={sheet === 'notifications'}
        onClose={closeSheet}
      />
      <BottomSheet
        open={sheet === 'leave'}
        onClose={closeSheet}
        title={t('Phone.roomInfo.leave_title', { name })}
      >
        <div className={listCss.confirm}>
          <span>{t('Phone.roomInfo.leave_text')}</span>
          {error && (
            <span className={listCss.error} role="alert">
              {error}
            </span>
          )}
          <div className={listCss.confirmActions}>
            <button type="button" className={listCss.flatButton} onClick={closeSheet}>
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={listCss.criticalButton}
              aria-disabled={leaving}
              onClick={handleLeave}
            >
              {leaving ? t('Phone.common.leaving') : t('Phone.common.leave')}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

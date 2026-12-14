import React, { ReactNode, useCallback, useMemo, useState } from 'react';
import { Icon, IconSrc } from 'folds';
import { MatrixEvent, MsgType } from 'matrix-js-sdk';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useRoomMembers } from '../../../../hooks/useRoomMembers';
import { useStateEvent } from '../../../../hooks/useStateEvent';
import { useSpaceOptionally } from '../../../../hooks/useSpace';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useRoomPinnedEvents } from '../../../../hooks/useRoomPinnedEvents';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useOpenUserRoomProfile } from '../../../../state/hooks/userRoomProfile';
import { StateEvent } from '../../../../../types/matrix/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import {
  getDirectRoomAvatarUrl,
  getMemberAvatarMxc,
  getMemberDisplayName,
  getRoomAvatarUrl,
} from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { timeDayMonthYear } from '../../../../utils/time';
import { RoomAvatar } from '../../../../components/room-avatar';
import { UserAvatar } from '../../../../components/user-avatar';
import { haptic } from '../../../../plugins/android/ui';
import { getHomePath } from '../../../pathUtils';
import { afterLayersClose, BottomSheet, EmptyState, ListRow, TopAppBar } from '../chrome';
import { PhoneAvatar, TintedInitials } from '../chrome/PhoneAvatar';
import * as listCss from '../conversations/conversations.css';
import { RoomNotificationMode } from '../../../../hooks/useRoomsNotificationPreferences';
import {
  NOTIFICATION_MODE_LABELS,
  RoomNotificationsSheet,
  useRoomNotificationMode,
} from './RoomNotificationsSheet';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { roomSettingsPath } from '../data/roomInfo';
import { InviteSheet } from './InviteSheet';
import { PinnedSheet } from './PinnedSheet';
import * as css from './room.css';

const MEMBERS_SHOWN = 8;
const FILES_SHOWN = 5;
const FILE_TYPES: string[] = [MsgType.File, MsgType.Image, MsgType.Video, MsgType.Audio];
const FILE_ICONS: Record<string, IconSrc> = {
  [MsgType.Image]: Icons.Photo,
  [MsgType.Video]: Icons.VideoCamera,
  [MsgType.Audio]: Icons.VolumeHigh,
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={css.group} aria-label={title}>
      <h2 className={css.groupTitle}>{title}</h2>
      {children}
    </section>
  );
}

function RowIcon({ src, critical }: { src: IconSrc; critical?: boolean }) {
  return (
    <span
      className={critical ? `${listCss.sheetIcon} ${listCss.sheetCritical}` : listCss.sheetIcon}
    >
      <Icon src={src} size="200" />
    </span>
  );
}

/** Files and media among the messages loaded in the live timeline, newest first. */
const recentFiles = (events: MatrixEvent[]): MatrixEvent[] =>
  events
    .filter(
      (event) =>
        !event.isRedacted() &&
        event.getType() === 'm.room.message' &&
        FILE_TYPES.includes(event.getContent().msgtype ?? '')
    )
    .reverse()
    .slice(0, FILES_SHOWN);

/** Room info: a pushed screen with the room's header and grouped lists. */
export function RoomInfo() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const name = useRoomName(room);
  const topic = useRoomTopic(room);
  const back = usePhoneBack();
  const members = useRoomMembers(mx, room.roomId);
  const encrypted = !!useStateEvent(room, StateEvent.RoomEncryption);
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
  const canInvite = permissions.action('invite', mx.getSafeUserId());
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
  const files = recentFiles(room.getLiveTimeline().getEvents());

  const avatarSrc = direct
    ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
    : getRoomAvatarUrl(mx, room, 96, authenticated);

  // The message opens in Room info's place, so back from it returns to the room.
  const handlePinnedOpen = (roomId: string, eventId: string) => {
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
            <RoomAvatar
              roomId={room.roomId}
              src={avatarSrc}
              renderFallback={() => <TintedInitials id={room.roomId} name={name} />}
            />
          </PhoneAvatar>
          <p className={css.infoName}>{name}</p>
          {topic && <span className={css.infoTopic}>{topic}</span>}
        </div>

        <section className={css.group}>
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Setting} />}
            title={t('Phone.roomSettings.title')}
            subtitle={t('Phone.roomInfo.settings_text')}
            onClick={() => navigate(roomSettingsPath(pathname))}
          />
          {canInvite && (
            <ListRow
              height={56}
              leading={<RowIcon src={Icons.UserPlus} />}
              title={t('Phone.invite.people')}
              onClick={() => setSheet('invite')}
            />
          )}
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Pin} />}
            title={t('Phone.room.pinned')}
            subtitle={t('Phone.roomInfo.pinned_count', { count: pinned.length })}
            onClick={() => setSheet('pinned')}
          />
        </section>

        <Group title={t('Phone.roomInfo.members')}>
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

        <Group title={t('Phone.roomInfo.files')}>
          {files.length === 0 ? (
            <EmptyState
              compact
              icon={Icons.File}
              title={t('Phone.roomInfo.no_files_title')}
              text={t('Phone.roomInfo.no_files')}
            />
          ) : (
            files.map((file) => (
              <ListRow
                key={file.getId()}
                height={56}
                leading={
                  <RowIcon src={FILE_ICONS[file.getContent().msgtype ?? ''] ?? Icons.File} />
                }
                title={String(file.getContent().body ?? t('Phone.attach.file'))}
                subtitle={`${
                  getMemberDisplayName(room, file.getSender() ?? '') ?? file.getSender()
                } · ${timeDayMonthYear(file.getTs())}`}
              />
            ))
          )}
        </Group>

        <Group title={t('Phone.notifications.title')}>
          <ListRow
            height={56}
            leading={
              <RowIcon src={mode === RoomNotificationMode.Mute ? Icons.BellOff : Icons.Bell} />
            }
            title={t('Phone.notifications.title')}
            subtitle={t(NOTIFICATION_MODE_LABELS[mode])}
            onClick={() => setSheet('notifications')}
          />
        </Group>

        <Group title={t('Phone.roomInfo.encryption')}>
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Lock} />}
            title={encrypted ? t('Phone.roomInfo.encrypted') : t('Phone.roomInfo.not_encrypted')}
            subtitle={
              encrypted
                ? t('Phone.roomInfo.encrypted_text')
                : t('Phone.roomInfo.not_encrypted_text')
            }
          />
        </Group>

        <section className={css.group}>
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.LogOut} critical />}
            title={<span className={listCss.sheetCritical}>{t('Phone.roomInfo.leave')}</span>}
            onClick={() => {
              setError(undefined);
              setSheet('leave');
            }}
          />
        </section>
      </div>

      {canInvite && <InviteSheet room={room} open={sheet === 'invite'} onClose={closeSheet} />}
      <PinnedSheet
        room={room}
        open={sheet === 'pinned'}
        onClose={closeSheet}
        onOpen={handlePinnedOpen}
      />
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

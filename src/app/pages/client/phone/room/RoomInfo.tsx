import React, { ReactNode, useCallback, useMemo, useState } from 'react';
import { Icon, IconSrc } from 'folds';
import { MatrixEvent, MsgType } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useRoomMembers } from '../../../../hooks/useRoomMembers';
import { useStateEvent } from '../../../../hooks/useStateEvent';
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
import { afterLayersClose, BottomSheet, ListRow, TopAppBar } from '../chrome';
import { PhoneAvatar } from '../conversations/SpaceSwitcherSheet';
import * as listCss from '../conversations/conversations.css';
import { RoomNotificationMode } from '../../../../hooks/useRoomsNotificationPreferences';
import {
  NOTIFICATION_MODE_LABELS,
  RoomNotificationsSheet,
  useRoomNotificationMode,
} from './RoomNotificationsSheet';
import { usePhoneBack } from './PhoneRoom';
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
  const [sheet, setSheet] = useState<'notifications' | 'leave'>();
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
      setError('Couldn’t leave the room. Try again.');
      setLeaving(false);
    }
  };

  return (
    <div className={css.screen}>
      <TopAppBar title="Room info" onBack={back} />
      <div className={css.info}>
        <div className={css.infoHeader}>
          <PhoneAvatar size={48} shape={direct ? 'circle' : 'square'}>
            <RoomAvatar
              roomId={room.roomId}
              src={avatarSrc}
              renderFallback={() => nameInitials(name)}
            />
          </PhoneAvatar>
          <p className={css.infoName}>{name}</p>
          {topic && <span className={css.infoTopic}>{topic}</span>}
        </div>

        <Group title="Members">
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
              />
            );
          })}
          {joined.length > MEMBERS_SHOWN && (
            <button
              type="button"
              className={css.moreButton}
              onClick={() => setShowAll((all) => !all)}
            >
              {showAll ? 'Show fewer' : `Show all ${joined.length} members`}
            </button>
          )}
        </Group>

        <Group title="Files">
          {files.length === 0 ? (
            <div className={css.groupNote}>No files in recent messages.</div>
          ) : (
            files.map((file) => (
              <ListRow
                key={file.getId()}
                height={56}
                leading={
                  <RowIcon src={FILE_ICONS[file.getContent().msgtype ?? ''] ?? Icons.File} />
                }
                title={String(file.getContent().body ?? 'File')}
                subtitle={`${
                  getMemberDisplayName(room, file.getSender() ?? '') ?? file.getSender()
                } · ${timeDayMonthYear(file.getTs())}`}
              />
            ))
          )}
        </Group>

        <Group title="Notifications">
          <ListRow
            height={56}
            leading={
              <RowIcon src={mode === RoomNotificationMode.Mute ? Icons.BellOff : Icons.Bell} />
            }
            title="Notifications"
            subtitle={NOTIFICATION_MODE_LABELS[mode]}
            onClick={() => setSheet('notifications')}
          />
        </Group>

        <Group title="Encryption">
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Lock} />}
            title={encrypted ? 'Encrypted' : 'Not encrypted'}
            subtitle={
              encrypted
                ? 'Messages are end-to-end encrypted.'
                : 'Messages are not end-to-end encrypted.'
            }
          />
        </Group>

        <section className={css.group}>
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.LogOut} critical />}
            title={<span className={listCss.sheetCritical}>Leave room</span>}
            onClick={() => {
              setError(undefined);
              setSheet('leave');
            }}
          />
        </section>
      </div>

      <RoomNotificationsSheet
        roomId={room.roomId}
        open={sheet === 'notifications'}
        onClose={closeSheet}
      />
      <BottomSheet open={sheet === 'leave'} onClose={closeSheet} title={`Leave ${name}?`}>
        <div className={listCss.confirm}>
          <span>You will stop getting its messages.</span>
          {error && (
            <span className={listCss.error} role="alert">
              {error}
            </span>
          )}
          <div className={listCss.confirmActions}>
            <button type="button" className={listCss.flatButton} onClick={closeSheet}>
              Cancel
            </button>
            <button
              type="button"
              className={listCss.criticalButton}
              aria-disabled={leaving}
              onClick={handleLeave}
            >
              {leaving ? 'Leaving…' : 'Leave'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

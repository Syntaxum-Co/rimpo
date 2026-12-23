import React, { KeyboardEvent, useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Icon,
  IconButton,
  IconSrc,
  Scroll,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
} from 'folds';
import { Room, RoomMember } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { StateEvent } from '../../../../types/matrix/room';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useIsDirectRoom } from '../../../hooks/useRoom';
import { useRoomName, useRoomTopic } from '../../../hooks/useRoomMeta';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { useRoomPinnedEvents } from '../../../hooks/useRoomPinnedEvents';
import { usePowerLevelsContext } from '../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../hooks/useRoomPermissions';
import {
  getRoomNotificationMode,
  getRoomNotificationModeIcon,
  useRoomsNotificationPreferencesContext,
} from '../../../hooks/useRoomsNotificationPreferences';
import { useSpaceOptionally } from '../../../hooks/useSpace';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { ROOM_INFO_TABS, RoomInfoTab } from '../../../state/roomInfoPanel';
import { RoomNotificationModeSwitcher } from '../../../components/RoomNotificationSwitcher';
import { InviteUserPrompt } from '../../../components/invite-user-prompt';
import { UserAvatar } from '../../../components/user-avatar';
import { Time } from '../../../components/message';
import { getHomeSearchPath, getSpaceSearchPath, withSearchParam } from '../../../pages/pathUtils';
import { _SearchPathSearchParams } from '../../../pages/paths';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { getMemberDisplayName } from '../../../utils/room';
import { bytesToSize } from '../../../utils/common';
import { FadeIn } from '../../../styles/Motion.css';
import { useIsNotes } from '../../notes/useNotes';
import { MembersDrawer } from '../MembersDrawer';
import { unpinEvent } from '../room-pin-menu';
import { useMessageRow } from '../useMessageRow';
import { useFavorite } from './useFavorite';
import { fileIcon, fileName, fileSize } from './roomFiles';
import { useCopied } from './useCopied';
import { useRoomAccessFacts } from './useRoomAccessFacts';
import { useRoomFiles } from './useRoomFiles';
import { useRoomOrigin } from './useRoomOrigin';
import * as css from './RoomInfoPanel.css';

function QuickAction({
  icon,
  label,
  pressed,
  onClick,
}: {
  icon: IconSrc;
  label: string;
  pressed?: boolean;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button type="button" className={css.QuickAction} aria-pressed={pressed} onClick={onClick}>
      <Icon size="100" src={icon} filled={pressed} />
      <span className={css.QuickActionLabel}>{label}</span>
    </button>
  );
}

function InfoTab({ room, members }: { room: Room; members: RoomMember[] }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const space = useSpaceOptionally();
  const direct = useIsDirectRoom();
  const notes = useIsNotes(room.roomId);
  const name = useRoomName(room);
  const topic = useRoomTopic(room);
  const origin = useRoomOrigin(room);
  const joined = members.filter(({ membership }) => membership === 'join').length;
  const { icon, summary, rows } = useRoomAccessFacts(
    room,
    members,
    direct && joined <= 2 ? name : undefined
  );
  const { favorite, toggleFavorite } = useFavorite(room);
  const [copied, copyId] = useCopied(room.roomId);
  const [failed, setFailed] = useState(false);
  const [invite, setInvite] = useState(false);
  const permissions = useRoomPermissions(useRoomCreators(room), usePowerLevelsContext());
  const canInvite = permissions.action('invite', mx.getSafeUserId());
  const mode = getRoomNotificationMode(useRoomsNotificationPreferencesContext(), room.roomId);

  const handleFavorite = () => {
    setFailed(false);
    toggleFavorite().catch(() => setFailed(true));
  };
  const handleSearch = () => {
    const params: _SearchPathSearchParams = { rooms: room.roomId };
    const path = space
      ? getSpaceSearchPath(getCanonicalAliasOrRoomId(mx, space.roomId))
      : getHomeSearchPath();
    navigate(withSearchParam(path, params));
  };

  return (
    <div className={css.Body}>
      {!notes && (
        <div className={css.QuickActions}>
          <QuickAction
            icon={Icons.Star}
            label={t('Room.info.favorite')}
            pressed={favorite}
            onClick={handleFavorite}
          />
          <RoomNotificationModeSwitcher roomId={room.roomId} value={mode}>
            {(handleOpen) => (
              <QuickAction
                icon={getRoomNotificationModeIcon(mode)}
                label={t('Room.menu.notifications')}
                onClick={handleOpen}
              />
            )}
          </RoomNotificationModeSwitcher>
          {canInvite && (
            <QuickAction
              icon={Icons.UserPlus}
              label={t('Room.info.invite')}
              onClick={() => setInvite(true)}
            />
          )}
          {!room.hasEncryptionStateEvent() && (
            <QuickAction icon={Icons.Search} label={t('Room.info.search')} onClick={handleSearch} />
          )}
        </div>
      )}
      {invite && <InviteUserPrompt room={room} requestClose={() => setInvite(false)} />}
      {failed && (
        <p role="alert" className={css.Failed}>
          {t('Phone.roomActions.error_favorite')}
        </p>
      )}
      {(topic || origin) && (
        <section className={css.Section}>
          <h3 className={css.SectionTitle}>{t('Room.info.about')}</h3>
          {topic && <p className={css.Paragraph}>{topic}</p>}
          {origin && <p className={css.Muted}>{origin}</p>}
        </section>
      )}
      <section className={css.Section}>
        <h3 className={css.SectionTitle}>{t('Room.info.access')}</h3>
        <p className={css.Statement}>
          <Icon size="100" src={icon} />
          <span>{summary}</span>
        </p>
        <dl className={css.Facts}>
          {rows.map(({ label, text }) => (
            <div key={label} className={css.Fact}>
              <dt className={css.FactLabel}>{label}</dt>
              <dd className={css.FactText}>{text}</dd>
            </div>
          ))}
          <div className={css.Fact}>
            <dt className={css.FactLabel}>{t('Pages.manage.room_id')}</dt>
            <dd className={css.FactCopy}>
              <span className={css.FactText} aria-live="polite">
                {copied ? t('Phone.settings.copied') : room.roomId}
              </span>
              <IconButton
                size="300"
                radii="300"
                fill="None"
                aria-label={`${t('Pages.settings.copy')}: ${t('Pages.manage.room_id')}`}
                onClick={copyId}
              >
                <Icon size="100" src={copied ? Icons.Check : Icons.Copy} />
              </IconButton>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className={css.Empty}>
      <p className={css.EmptyTitle}>{title}</p>
      <p className={css.Muted}>{text}</p>
    </div>
  );
}

function PinnedRow({
  room,
  eventId,
  onOpen,
  onUnpin,
}: {
  room: Room;
  eventId: string;
  onOpen: () => void;
  onUnpin?: () => void;
}) {
  const { t } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [dateFormatString] = useSetting(settingsAtom, 'dateFormatString');
  const message = useMessageRow(room, eventId);
  if (!message) {
    return (
      <li className={css.RowLoading}>
        <Spinner size="100" variant="Secondary" />
      </li>
    );
  }
  return (
    <li className={css.Row}>
      <button
        type="button"
        className={css.RowButton}
        disabled={!message.available}
        onClick={onOpen}
      >
        <Avatar size="200" radii="Pill">
          <UserAvatar userId={message.senderId} src={message.avatarUrl} alt={message.sender} />
        </Avatar>
        <span className={css.RowContent}>
          <span className={css.RowHead}>
            <span className={css.RowTitle}>{message.sender}</span>
            {message.ts !== undefined && (
              <Time ts={message.ts} hour24Clock={hour24Clock} dateFormatString={dateFormatString} />
            )}
          </span>
          <span className={css.RowText}>{message.text}</span>
        </span>
      </button>
      {onUnpin && (
        <IconButton
          className={css.RowAction}
          variant="Background"
          size="300"
          radii="300"
          aria-label={t('Room.action.unpin')}
          title={t('Room.action.unpin')}
          onClick={onUnpin}
        >
          <Icon size="100" src={Icons.Cross} />
        </IconButton>
      )}
    </li>
  );
}

function PinnedTab({ room }: { room: Room }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { navigateRoom } = useRoomNavigate();
  const pinned = useRoomPinnedEvents(room);
  const permissions = useRoomPermissions(useRoomCreators(room), usePowerLevelsContext());
  const canUnpin = permissions.stateEvent(StateEvent.RoomPinnedEvents, mx.getSafeUserId());
  const [failed, setFailed] = useState(false);
  // The last one pinned first.
  const ids = useMemo(() => [...pinned].reverse(), [pinned]);

  if (ids.length === 0) {
    return <Empty title={t('Room.info.pinned_empty')} text={t('Room.info.pinned_empty_text')} />;
  }
  return (
    <>
      {failed && (
        <p role="alert" className={css.Failed}>
          {t('Room.info.unpin_failed')}
        </p>
      )}
      <ul className={css.List}>
        {ids.map((eventId) => (
          <PinnedRow
            key={eventId}
            room={room}
            eventId={eventId}
            onOpen={() => navigateRoom(room.roomId, eventId)}
            onUnpin={
              canUnpin
                ? () => {
                    setFailed(false);
                    unpinEvent(mx, room, eventId).catch(() => setFailed(true));
                  }
                : undefined
            }
          />
        ))}
      </ul>
    </>
  );
}

function FilesTab({ room }: { room: Room }) {
  const { t, i18n } = useTranslation();
  const { navigateRoom } = useRoomNavigate();
  const { files, loading, failed, hasMore, loadMore } = useRoomFiles(room);
  const date = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }),
    [i18n.language]
  );

  return (
    <>
      {files.length === 0 && !loading && !failed && !hasMore && (
        <Empty title={t('Phone.roomInfo.no_files_title')} text={t('Room.info.no_files')} />
      )}
      <ul className={css.List}>
        {files.map((file) => {
          const content = file.getContent();
          const id = file.getId() ?? '';
          const size = fileSize(content);
          const facts = [
            getMemberDisplayName(room, file.getSender() ?? ''),
            size && bytesToSize(size),
            date.format(file.getTs()),
          ];
          return (
            <li key={id} className={css.Row}>
              <button
                type="button"
                className={css.RowButton}
                onClick={() => navigateRoom(room.roomId, id)}
              >
                <span className={css.RowIcon}>
                  <Icon size="200" src={fileIcon(content)} />
                </span>
                <span className={css.RowContent}>
                  <span className={css.RowTitle}>{fileName(content) ?? t('Room.info.file')}</span>
                  <span className={css.Muted}>{facts.filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {failed && (
        <p role="alert" className={css.Failed}>
          {t('Room.info.files_failed')}
        </p>
      )}
      {loading && (
        <div className={css.RowLoading}>
          <Spinner size="200" variant="Secondary" />
        </div>
      )}
      {!loading && (hasMore || failed) && (
        <button type="button" className={css.More} onClick={loadMore}>
          {failed ? t('Room.info.retry') : t('Room.info.files_more')}
        </button>
      )}
    </>
  );
}

type RoomInfoPanelProps = {
  room: Room;
  members: RoomMember[];
  tab: RoomInfoTab;
  onTabChange: (tab: RoomInfoTab) => void;
  onClose: () => void;
};

/** Everything about a room in one place beside the conversation. */
export function RoomInfoPanel({ room, members, tab, onTabChange, onClose }: RoomInfoPanelProps) {
  const { t } = useTranslation();
  const notes = useIsNotes(room.roomId);
  // Nobody else is in the notes.
  const tabs = ROOM_INFO_TABS.filter((item) => !notes || item !== 'people');
  const labels: Record<RoomInfoTab, string> = {
    info: t('Room.info.tab_info'),
    pinned: t('Room.info.tab_pinned'),
    files: t('Room.info.tab_files'),
    people: t('Room.info.tab_people'),
  };

  // Arrows move between tabs; Tab goes on to what the tab shows.
  const handleKeyDown = (evt: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[evt.key];
    if (!step) return;
    evt.preventDefault();
    const count = tabs.length;
    const next = tabs[(tabs.indexOf(tab) + step + count) % count];
    onTabChange(next);
    evt.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-tab=${next}]`)?.focus();
  };

  return (
    <aside className={css.Panel} aria-label={t('Room.info.title')}>
      <header className={css.Header}>
        <div className={css.Tabs} role="tablist" aria-label={t('Room.info.title')}>
          {tabs.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              id={`room-info-tab-${item}`}
              data-tab={item}
              aria-selected={item === tab}
              aria-controls="room-info-panel"
              tabIndex={item === tab ? 0 : -1}
              className={css.Tab}
              onClick={() => onTabChange(item)}
              onKeyDown={handleKeyDown}
            >
              {labels[item]}
            </button>
          ))}
        </div>
        <TooltipProvider
          position="Bottom"
          align="End"
          offset={4}
          tooltip={
            <Tooltip>
              <Text size="T300">{t('Room.info.close')}</Text>
            </Tooltip>
          }
        >
          {(triggerRef) => (
            <IconButton
              ref={triggerRef}
              variant="Background"
              size="300"
              radii="300"
              aria-label={t('Room.info.close')}
              onClick={onClose}
            >
              <Icon size="200" src={Icons.Cross} />
            </IconButton>
          )}
        </TooltipProvider>
      </header>
      <Box
        key={tab}
        id="room-info-panel"
        role="tabpanel"
        aria-labelledby={`room-info-tab-${tab}`}
        grow="Yes"
        direction="Column"
        className={FadeIn}
        style={{ minHeight: 0 }}
      >
        {tab === 'people' ? (
          <MembersDrawer room={room} members={members} embedded />
        ) : (
          <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
            {tab === 'info' && <InfoTab room={room} members={members} />}
            {tab === 'pinned' && <PinnedTab room={room} />}
            {tab === 'files' && <FilesTab room={room} />}
          </Scroll>
        )}
      </Box>
    </aside>
  );
}

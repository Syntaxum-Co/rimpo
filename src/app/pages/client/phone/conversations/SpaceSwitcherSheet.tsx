import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Avatar, Icon, toRem } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { nameInitials } from '../../../../utils/common';
import { getRoomAvatarUrl } from '../../../../utils/room';
import { RoomAvatar } from '../../../../components/room-avatar';
import colorMXID from '../../../../../util/colorMXID';
import { BottomSheet, ListRow } from '../chrome';
import { entryKey, SpaceEntry } from '../data/spaces';
import { countUnreadRooms, isRoomUnread } from '../data/conversations';
import { useSpaceEntries } from '../hooks/useSpaceGraph';
import * as css from './conversations.css';

type PhoneAvatarProps = {
  size: 32 | 36 | 48 | 64 | 96;
  shape: keyof typeof css.avatarShape;
  children: ReactNode;
};

/** A folds avatar at a phone size: 48 dp in lists, 32 dp in the bar and sheets. */
export function PhoneAvatar({ size, shape, children }: PhoneAvatarProps) {
  return (
    <Avatar
      aria-hidden
      className={css.avatarShape[shape]}
      style={{ width: toRem(size), height: toRem(size), fontSize: toRem(size * 0.4) }}
    >
      {children}
    </Avatar>
  );
}

/** Initials on a tint of the room's own hue, for rooms without a picture. */
export function TintedInitials({ id, name }: { id: string; name: string }) {
  return (
    <span className={css.tint} style={{ ['--phone-tint' as string]: colorMXID(id) }}>
      {nameInitials(name)}
    </span>
  );
}

export const useEntryName = (entry: SpaceEntry): string => {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  if (entry.kind === 'direct') return t('Phone.spaces.direct');
  if (entry.kind === 'other') return t('Phone.spaces.other');
  return mx.getRoom(entry.spaceId)?.name ?? t('Phone.spaces.space');
};

/** The 32 dp rounded-square mark of a switcher entry: the space avatar, or an icon. */
export function EntryAvatar({ entry }: { entry: SpaceEntry }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useEntryName(entry);
  if (entry.kind !== 'space') {
    return (
      <PhoneAvatar size={32} shape="square">
        <span className={css.entryIcon}>
          <Icon src={entry.kind === 'direct' ? Icons.User : Icons.Hash} size="200" />
        </span>
      </PhoneAvatar>
    );
  }
  const room = mx.getRoom(entry.spaceId);
  const src = room ? getRoomAvatarUrl(mx, room, 96, authenticated) : undefined;
  return (
    <PhoneAvatar size={32} shape="square">
      <RoomAvatar
        roomId={entry.spaceId}
        src={src}
        renderFallback={() => <TintedInitials id={entry.spaceId} name={name} />}
      />
    </PhoneAvatar>
  );
}

function EntryRow({
  entry,
  selected,
  unreadCount,
  onSelect,
}: {
  entry: SpaceEntry;
  selected: boolean;
  unreadCount: number;
  onSelect: (entry: SpaceEntry) => void;
}) {
  const { t } = useTranslation();
  const name = useEntryName(entry);
  return (
    <ListRow
      height={56}
      leading={<EntryAvatar entry={entry} />}
      title={name}
      trailing={
        <span className={css.rowIndicators}>
          {unreadCount > 0 && (
            <span
              className={css.badge}
              aria-label={t('Phone.conversations.unread', { count: unreadCount })}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          {selected && (
            <span role="img" aria-label={t('Phone.common.current')} className={css.check}>
              <Icon src={Icons.Check} size="200" />
            </span>
          )}
        </span>
      }
      onClick={() => onSelect(entry)}
    />
  );
}

type SpaceSwitcherSheetProps = {
  open: boolean;
  onClose: () => void;
  current: SpaceEntry;
  onSelect: (entry: SpaceEntry) => void;
  onJoinOrCreate: () => void;
};

/**
 * The sheet's rows. Rendered only while the sheet is mounted, so the per-entry room lists and
 * unread counts are not computed while it is closed.
 */
function SwitcherEntries({
  current,
  onSelect,
  onJoinOrCreate,
}: Omit<SpaceSwitcherSheetProps, 'open' | 'onClose'>) {
  const { t } = useTranslation();
  const { entries, roomsFor } = useSpaceEntries();
  const unread = useAtomValue(roomToUnreadAtom);
  const currentKey = entryKey(current);

  const row = (entry: SpaceEntry) => (
    <EntryRow
      key={entryKey(entry)}
      entry={entry}
      selected={entryKey(entry) === currentKey}
      unreadCount={countUnreadRooms(roomsFor(entry), (id) => isRoomUnread(unread, id))}
      onSelect={onSelect}
    />
  );
  const spaces = entries.filter((entry) => entry.kind === 'space');
  const others = entries.filter((entry) => entry.kind !== 'space');

  return (
    <>
      {spaces.map(row)}
      {spaces.length > 0 && <div className={css.sheetDivider} />}
      {others.map(row)}
      <ListRow
        height={56}
        leading={
          <span className={classNames(css.sheetIcon, css.sheetAction)}>
            <Icon src={Icons.Plus} size="200" />
          </span>
        }
        title={<span className={css.sheetAction}>{t('Phone.spaces.join_or_create')}</span>}
        onClick={onJoinOrCreate}
      />
    </>
  );
}

/** "Your spaces": each space with its unread rooms, then direct messages and other rooms. */
export function SpaceSwitcherSheet({
  open,
  onClose,
  current,
  onSelect,
  onJoinOrCreate,
}: SpaceSwitcherSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.spaces.title')}>
      <SwitcherEntries current={current} onSelect={onSelect} onJoinOrCreate={onJoinOrCreate} />
    </BottomSheet>
  );
}

import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { nameInitials } from '../../../../utils/common';
import { getRoomAvatarUrl } from '../../../../utils/room';
import { RoomAvatar } from '../../../../components/room-avatar';
import { BottomSheet, ListRow } from '../chrome';
import { entryKey, SpaceEntry } from '../data/spaces';
import { countUnreadRooms, isRoomUnread } from '../data/conversations';
import { useSpaceEntries } from '../hooks/useSpaceGraph';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { actionList, iconButton, rippleHost } from '../chrome/chrome.css';
import * as css from './conversations.css';

export const useEntryName = (entry: SpaceEntry): string => {
  const mx = useMatrixClient();
  const { t } = useTranslation();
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
          <Icon src={Icons.Hash} size="200" />
        </span>
      </PhoneAvatar>
    );
  }
  const room = mx.getRoom(entry.spaceId);
  const src = room ? getRoomAvatarUrl(mx, room, 96, authenticated) : undefined;
  return (
    <PhoneAvatar size={32} shape="square">
      <RoomAvatar roomId={entry.spaceId} src={src} renderFallback={() => nameInitials(name)} />
    </PhoneAvatar>
  );
}

function EntryRow({
  entry,
  selected,
  unreadCount,
  onSelect,
  onManage,
}: {
  entry: SpaceEntry;
  selected: boolean;
  unreadCount: number;
  onSelect: (entry: SpaceEntry) => void;
  /** Opens this entry's settings, from a button of its own in the row. */
  onManage?: () => void;
}) {
  const { t } = useTranslation();
  const name = useEntryName(entry);
  const row = (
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
  return (
    <li className={classNames(css.entryItem, selected && css.entryItemSelected)}>
      <div className={css.entryItemRow}>{row}</div>
      {onManage && (
        <button
          type="button"
          className={classNames(iconButton, rippleHost, css.entryManage)}
          aria-label={t('Phone.spaces.manage', { name })}
          onClick={onManage}
        >
          <Icon src={Icons.Setting} size="200" />
        </button>
      )}
    </li>
  );
}

type SpaceSwitcherSheetProps = {
  open: boolean;
  onClose: () => void;
  current: SpaceEntry;
  onSelect: (entry: SpaceEntry) => void;
  onJoinOrCreate: () => void;
  /** Opens the selected space's page (name, topic, invites, its rooms). */
  onManage: (spaceId: string) => void;
};

/**
 * The sheet's rows. Rendered only while the sheet is mounted, so the per-entry room lists and
 * unread counts are not computed while it is closed.
 */
function SwitcherEntries({
  current,
  onSelect,
  onJoinOrCreate,
  onManage,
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
      onManage={
        entry.kind === 'space' && entryKey(entry) === currentKey
          ? () => onManage(entry.spaceId)
          : undefined
      }
    />
  );
  const spaces = entries.filter((entry) => entry.kind === 'space');
  const others = entries.filter((entry) => entry.kind !== 'space');

  return (
    <>
      {spaces.length > 0 && (
        <>
          <ul className={actionList}>{spaces.map(row)}</ul>
          <div className={css.sheetDivider} />
        </>
      )}
      <ul className={actionList}>
        {others.map(row)}
        <li className={css.entryItem}>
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
        </li>
      </ul>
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
  onManage,
}: SpaceSwitcherSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.spaces.title')}>
      <SwitcherEntries
        current={current}
        onSelect={onSelect}
        onJoinOrCreate={onJoinOrCreate}
        onManage={onManage}
      />
    </BottomSheet>
  );
}

import React from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import type { NavFilter } from './navItems';
import { navFilterAtomFamily } from './navFilter';
import * as css from './styles.css';

const FILTERS: ReadonlyArray<{ key: NavFilter; label: string }> = [
  { key: 'all', label: 'Desktop.shell.filter_all' },
  { key: 'unread', label: 'Desktop.shell.filter_unread' },
];

type NavFilterChipsProps = {
  /** The list these chips filter. */
  navId: string;
  /** The rooms it holds, to count the unread ones. */
  roomIds: readonly string[];
};

/** All or Unread, as over the phone's lists. The count is of unread rooms, not messages. */
export function NavFilterChips({ navId, roomIds }: NavFilterChipsProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useAtom(navFilterAtomFamily(navId));
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const unread = [...new Set(roomIds)].flatMap((id) => roomToUnread.get(id) ?? []);
  const mention = unread.some(({ highlight }) => highlight > 0);

  return (
    <div className={css.FilterChips} role="group" aria-label={t('Desktop.shell.filters')}>
      {FILTERS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={css.FilterChip}
          aria-pressed={filter === key}
          onClick={() => setFilter(key)}
        >
          {t(label)}
          {key === 'unread' && unread.length > 0 && (
            <span className={css.FilterChipCount} data-mention={mention}>
              {unread.length > 99 ? '99+' : unread.length}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

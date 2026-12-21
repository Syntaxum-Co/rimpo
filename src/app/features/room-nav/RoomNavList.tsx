import React, { ReactNode, RefObject, useMemo } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, config, Icon, Text } from 'folds';
import { Icons } from '../../icons';
import { NavCategory, NavCategoryHeader } from '../../components/nav';
import { VirtualTile } from '../../components/virtualizer';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { useCallEmbed } from '../../hooks/useCallEmbed';
import { useCategoryHandler } from '../../hooks/useCategoryHandler';
import { useIsFavoriteRoom } from '../../hooks/useFavoriteRooms';
import {
  getRoomNotificationMode,
  useRoomsNotificationPreferencesContext,
} from '../../hooks/useRoomsNotificationPreferences';
import { useClosedNavCategoriesAtom } from '../../state/hooks/closedNavCategories';
import { makeNavCategoryId } from '../../state/closedNavCategories';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { RoomNavCategoryButton } from './RoomNavCategoryButton';
import { RoomNavItem } from './RoomNavItem';
import { FAVORITES_SECTION, navItems, NavSection } from './navItems';
import { navFilterAtomFamily } from './navFilter';
import * as css from './styles.css';

type RoomNavListProps = {
  /** Names the list; its filter and its closed sections are remembered under this ID. */
  navId: string;
  sections: readonly NavSection[];
  sectionName: (sectionId: string) => string;
  /** Something at the end of a section's title, such as a way to open that space. */
  sectionAction?: (sectionId: string) => ReactNode;
  scrollRef: RefObject<HTMLDivElement>;
  linkPath: (roomId: string) => string;
  isDirect: (roomId: string) => boolean;
  unique?: boolean;
  emptySections?: boolean;
};

/** A sidebar's rooms under collapsible sections, favorites first, filtered by its chips. */
export function RoomNavList({
  navId,
  sections,
  sectionName,
  sectionAction,
  scrollRef,
  linkPath,
  isDirect,
  unique,
  emptySections,
}: RoomNavListProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const [filter, setFilter] = useAtom(navFilterAtomFamily(navId));
  const [closedCategories, setClosedCategories] = useAtom(useClosedNavCategoriesAtom());
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const notificationPreferences = useRoomsNotificationPreferencesContext();
  const isFavorite = useIsFavoriteRoom();
  const selectedRoomId = useSelectedRoom();
  const callRoomId = useCallEmbed()?.roomId;

  const items = useMemo(
    () =>
      navItems({
        sections,
        filter,
        isUnread: (id) => roomToUnread.has(id),
        isFavorite,
        isClosed: (id) => closedCategories.has(makeNavCategoryId(navId, id)),
        isKept: (id) => id === selectedRoomId || id === callRoomId,
        unique,
        emptySections,
      }),
    [
      sections,
      filter,
      roomToUnread,
      isFavorite,
      closedCategories,
      navId,
      selectedRoomId,
      callRoomId,
      unique,
      emptySections,
    ]
  );

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 36,
    getItemKey: (index) => {
      const item = items[index];
      return item.kind === 'section' ? item.sectionId : `${item.sectionId}|${item.roomId}`;
    },
    overscan: 10,
  });

  const handleCategoryClick = useCategoryHandler(setClosedCategories, (categoryId) =>
    closedCategories.has(categoryId)
  );

  if (items.length === 0 && filter === 'unread') {
    return (
      <div className={css.CaughtUp}>
        <Icon src={Icons.CheckTwice} size="400" />
        <Text size="T300" align="Center">
          {t('Desktop.shell.caught_up')}
        </Text>
        <Button size="300" variant="Secondary" fill="Soft" onClick={() => setFilter('all')}>
          <Text size="B300">{t('Desktop.shell.show_all')}</Text>
        </Button>
      </div>
    );
  }

  return (
    <NavCategory style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((vItem) => {
        const item = items[vItem.index];
        if (!item) return null;

        if (item.kind === 'section') {
          const categoryId = makeNavCategoryId(navId, item.sectionId);
          const closed = closedCategories.has(categoryId);
          return (
            <VirtualTile virtualItem={vItem} key={vItem.key} ref={virtualizer.measureElement}>
              <div style={{ paddingTop: vItem.index === 0 ? undefined : config.space.S300 }}>
                <NavCategoryHeader>
                  <RoomNavCategoryButton
                    data-category-id={categoryId}
                    onClick={handleCategoryClick}
                    closed={closed}
                    aria-expanded={!closed}
                  >
                    {item.sectionId === FAVORITES_SECTION
                      ? t('Desktop.shell.favorites')
                      : sectionName(item.sectionId)}
                  </RoomNavCategoryButton>
                  {item.sectionId !== FAVORITES_SECTION && sectionAction?.(item.sectionId)}
                </NavCategoryHeader>
              </div>
            </VirtualTile>
          );
        }

        const room = mx.getRoom(item.roomId);
        if (!room) return null;
        const direct = isDirect(item.roomId);
        return (
          <VirtualTile virtualItem={vItem} key={vItem.key} ref={virtualizer.measureElement}>
            <RoomNavItem
              room={room}
              selected={selectedRoomId === item.roomId}
              showAvatar={direct}
              direct={direct}
              linkPath={linkPath(item.roomId)}
              notificationMode={getRoomNotificationMode(notificationPreferences, item.roomId)}
            />
          </VirtualTile>
        );
      })}
    </NavCategory>
  );
}

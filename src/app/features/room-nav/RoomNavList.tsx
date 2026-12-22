import React, {
  ReactNode,
  RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, config, Icon, Text, toRem } from 'folds';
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
import { FadeIn } from '../../styles/Motion.css';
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

/** A quiet step per level; past the second one, names matter more than the step. */
const indent = (depth: number) => toRem(Math.min(depth, 2) * 12);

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

  // The scroller is an ancestor, so its ref is only set after this list's own first effects:
  // without a second render the virtualizer would have nothing to measure and show no rows.
  const [, setMounted] = useState(false);
  useLayoutEffect(() => setMounted(true), []);

  // When the sidebar around it renders again, that ref is empty while this list's effects run.
  // Taking that for "no scroller" would stop following the scroll, so keep the last one.
  const lastScroller = useRef<HTMLDivElement | null>(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => {
      lastScroller.current = scrollRef.current ?? lastScroller.current;
      return lastScroller.current;
    },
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

  // The rows of a section that was just opened fade in; those scrolled into view do not.
  const [opened, setOpened] = useState<string>();
  useEffect(() => {
    if (!opened) return undefined;
    const timer = window.setTimeout(() => setOpened(undefined), 300);
    return () => window.clearTimeout(timer);
  }, [opened]);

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
              <div
                style={{
                  paddingTop:
                    vItem.index === 0 ? undefined : config.space[item.depth > 0 ? 'S100' : 'S300'],
                  paddingLeft: indent(item.depth),
                }}
              >
                <NavCategoryHeader>
                  <RoomNavCategoryButton
                    data-category-id={categoryId}
                    onClick={(evt) => {
                      handleCategoryClick(evt);
                      setOpened(closed ? item.sectionId : undefined);
                    }}
                    closed={closed}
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
            <div
              className={opened === item.sectionId ? FadeIn : undefined}
              style={{ paddingLeft: indent(item.depth) }}
            >
              <RoomNavItem
                room={room}
                selected={selectedRoomId === item.roomId}
                showAvatar={direct}
                direct={direct}
                linkPath={linkPath(item.roomId)}
                notificationMode={getRoomNotificationMode(notificationPreferences, item.roomId)}
              />
            </div>
          </VirtualTile>
        );
      })}
    </NavCategory>
  );
}

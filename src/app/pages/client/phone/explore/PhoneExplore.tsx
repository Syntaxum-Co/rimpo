import React, { UIEvent, useCallback, useEffect, useState } from 'react';
import { Icon, Spinner } from 'folds';
import { useAtomValue } from 'jotai';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useClientConfig } from '../../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { getMxIdServer } from '../../../../utils/matrix';
import { RoomSummaryLoader } from '../../../../components/RoomSummaryLoader';
import { JoinAddress } from '../../../../components/join-address-prompt';
import {
  encodeSearchParamValueArray,
  getExploreServerPath,
  getHomeRoomPath,
  getSpacePath,
  withSearchParam,
} from '../../../pathUtils';
import { _RoomSearchParams } from '../../../paths';
import { EmptyState, ListRow, Notice, SkeletonRows, textButton, TopAppBar } from '../chrome';
import { JoinRoomSheet } from '../conversations/JoinRoomSheet';
import { usePhoneBack } from '../hooks/usePhoneBack';
import {
  DIRECTORY_FILTERS,
  DirectoryFilter,
  DirectoryRow,
  directoryRows,
  exploreServers,
} from '../data/explore';
import { useDirectory } from './useDirectory';
import { ExploreRow } from './ExploreRow';
import { OtherServerSheet, ServerSheet } from './ServerSheet';
import * as listCss from '../conversations/conversations.css';
import * as createCss from '../create/create.css';
import * as css from './explore.css';

const SEARCH_DELAY_MS = 350;
const LOAD_MORE_PX = 600;

/** The configured rooms and spaces, named by their server's summary. */
function Featured({ ids, onOpen }: { ids: string[]; onOpen: (row: DirectoryRow) => void }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const allRooms = useAtomValue(allRoomsAtom);
  return (
    <section aria-label={t('Pages.explore.featured')}>
      <h2 className={createCss.peopleLabel}>{t('Pages.explore.featured')}</h2>
      {ids.map((id) => (
        <RoomSummaryLoader key={id} roomIdOrAlias={id}>
          {(summary) => {
            const roomId = summary?.room_id ?? id;
            const [row] = directoryRows(
              [
                {
                  room_id: roomId,
                  canonical_alias: id,
                  name: summary?.name,
                  topic: summary?.topic,
                  avatar_url: summary?.avatar_url,
                  num_joined_members: summary?.num_joined_members ?? 0,
                  room_type: summary?.room_type,
                },
              ],
              (joinedId) => allRooms.includes(joinedId) && !!mx.getRoom(joinedId)
            );
            return <ExploreRow row={row} onOpen={onOpen} />;
          }}
        </RoomSummaryLoader>
      ))}
    </section>
  );
}

/**
 * Explore: the public rooms and spaces of a server, yours unless another is chosen from the
 * title, searched and filtered in place. A tap opens the room, or its preview with Join. The
 * search lives in the URL, so back from a preview returns to the same results.
 */
export function PhoneExplore() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const { server: routeServer } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { featuredCommunities } = useClientConfig();
  const allRooms = useAtomValue(allRoomsAtom);
  const { navigateRoom, navigateSpace } = useRoomNavigate();
  const own = getMxIdServer(mx.getSafeUserId());
  const server = routeServer ?? own ?? '';
  const term = searchParams.get('term') ?? '';
  const filter: DirectoryFilter =
    DIRECTORY_FILTERS.find(({ key }) => key === searchParams.get('type'))?.key ?? 'all';
  const [query, setQuery] = useState(term);
  const [sheet, setSheet] = useState<'server' | 'other' | 'join'>();
  const closeSheet = useCallback(() => setSheet(undefined), []);
  const directory = useDirectory(server, term, filter);
  const rows = directoryRows(directory.rooms, (roomId) => allRooms.includes(roomId));
  const featured = [...(featuredCommunities?.spaces ?? []), ...(featuredCommunities?.rooms ?? [])];
  const showFeatured = !term && server === own && featured.length > 0;

  const setParam = useCallback(
    (name: 'term' | 'type', value: string) =>
      setSearchParams(
        (params) => {
          const next = new URLSearchParams(params);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true }
      ),
    [setSearchParams]
  );

  useEffect(() => {
    const next = query.trim();
    if (next === term) return undefined;
    const timer = window.setTimeout(() => setParam('term', next), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query, term, setParam]);

  const open = (row: DirectoryRow) => {
    if (row.joined) {
      if (row.space) navigateSpace(row.roomId);
      else navigateRoom(row.roomId);
      return;
    }
    const path = row.space ? getSpacePath(row.address) : getHomeRoomPath(row.address);
    navigate(
      withSearchParam<_RoomSearchParams>(path, {
        viaServers: encodeSearchParamValueArray([server]),
      })
    );
  };

  // Chosen from a sheet: the screen takes the sheet's back entry.
  const openServer = (name: string) => {
    setSheet(undefined);
    navigate(getExploreServerPath(name), { replace: true });
  };

  const handleJoin = ({ roomIdOrAlias, viaServers, eventId }: JoinAddress) => {
    setSheet(undefined);
    const path = getHomeRoomPath(roomIdOrAlias, eventId);
    navigate(
      viaServers
        ? withSearchParam<_RoomSearchParams>(path, {
            viaServers: encodeSearchParamValueArray(viaServers),
          })
        : path,
      { replace: true }
    );
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_PX) directory.loadMore();
  };

  const searching =
    query.trim() !== '' && (query.trim() !== term || directory.status === 'loading');

  return (
    <div className={listCss.screen}>
      <TopAppBar
        title={t('Pages.explore.title')}
        subtitle={server}
        headingLabel={t('Pages.explore.change_server', { server })}
        onHeading={() => setSheet('server')}
        onBack={back}
      />
      <div className={css.search}>
        <form
          role="search"
          className={createCss.searchForm}
          onSubmit={(event) => event.preventDefault()}
        >
          <input
            type="search"
            className={createCss.searchInput}
            aria-label={t('Pages.explore.search')}
            placeholder={t('Pages.explore.search')}
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {searching && (
            <span
              className={createCss.searchSpinner}
              role="status"
              aria-label={t('Pages.explore.searching')}
            >
              <Spinner variant="Secondary" size="100" />
            </span>
          )}
          {query && (
            <button
              type="button"
              className={createCss.searchClear}
              aria-label={t('Phone.search.clear')}
              onClick={() => setQuery('')}
            >
              <Icon src={Icons.Cross} size="300" />
            </button>
          )}
        </form>
      </div>
      <div className={listCss.chips} role="group" aria-label={t('Pages.explore.filters')}>
        {DIRECTORY_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={listCss.chip}
            aria-pressed={filter === key}
            onClick={() => setParam('type', key === 'all' ? '' : key)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className={css.list} onScroll={handleScroll} aria-busy={directory.status === 'loading'}>
        {!term && (
          <ListRow
            leading={
              <span className={css.actionIcon}>
                <Icon src={Icons.Link} size="300" />
              </span>
            }
            title={<span className={css.name}>{t('Pages.explore.join_address')}</span>}
            subtitle={t('Pages.explore.join_address_hint')}
            onClick={() => setSheet('join')}
          />
        )}
        {showFeatured && <Featured ids={featured} onOpen={open} />}
        {showFeatured && rows.length > 0 && <h2 className={createCss.peopleLabel}>{server}</h2>}
        {directory.status === 'error' && (
          <Notice
            action={
              <button type="button" className={textButton} onClick={directory.retry}>
                {t('Phone.common.try_again')}
              </button>
            }
          >
            {t('Pages.explore.error', { server })}
          </Notice>
        )}
        {rows.map((row) => (
          <ExploreRow key={row.roomId} row={row} onOpen={open} />
        ))}
        {(directory.status === 'loading' || directory.loadingMore) && (
          <SkeletonRows count={directory.loadingMore ? 1 : 5} avatar="room" />
        )}
        {directory.status === 'ready' && rows.length === 0 && (
          <EmptyState
            icon={term ? Icons.Search : Icons.Explore}
            title={t(term ? 'Pages.explore.none_title' : 'Pages.explore.empty_title')}
            text={t(term ? 'Pages.explore.none_text' : 'Pages.explore.empty_text')}
          />
        )}
      </div>
      <ServerSheet
        open={sheet === 'server'}
        servers={exploreServers(own, featuredCommunities?.servers, server)}
        own={own}
        current={server}
        onSelect={openServer}
        onAdd={() => setSheet('other')}
        onClose={closeSheet}
      />
      <OtherServerSheet open={sheet === 'other'} onOpen={openServer} onClose={closeSheet} />
      <JoinRoomSheet
        open={sheet === 'join'}
        onClose={closeSheet}
        onJoin={handleJoin}
        title={t('Pages.explore.join_address')}
      />
    </div>
  );
}

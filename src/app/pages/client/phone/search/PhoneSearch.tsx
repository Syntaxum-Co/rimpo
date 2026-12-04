import React, {
  FormEvent,
  memo,
  UIEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { Icon, Spinner } from 'folds';
import { useSetAtom, useStore } from 'jotai';
import { Room, SearchOrderBy } from 'matrix-js-sdk';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import {
  MessageSearchParams,
  ResultItem,
  useMessageSearch,
} from '../../../../features/message-search/useMessageSearch';
import { UserAvatar } from '../../../../components/user-avatar';
import {
  getMemberAvatarMxc,
  getMemberDisplayName,
  trimReplyFromBody,
} from '../../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { decodeSearchParamValueArray } from '../../../pathUtils';
import { EmptyState, Notice, SkeletonRows, textButton, TopAppBar, useRipple } from '../chrome';
import { rippleHost } from '../chrome/chrome.css';
import { RoomRowAvatar } from '../chrome/RoomRowAvatar';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { formatConversationTime } from '../data/conversations';
import { roomThreadPath } from '../data/roomInfo';
import {
  dedupeByTarget,
  groupByRoom,
  highlightTerms,
  ResultTarget,
  resultTarget,
  snippetParts,
} from '../data/search';
import { useMinuteNow } from '../hooks/useMinuteNow';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { searchScrollAtom, useRecentSearches } from '../state';
import * as css from './search.css';

// Scrolled this close to the end, the next page of results loads.
const LOAD_MORE_PX = 600;

/** What a result shows of its event: the latest edit's text, without the reply fallback. */
const resultText = (content: Record<string, unknown>): string => {
  const shown = (content['m.new_content'] ?? content) as Record<string, unknown>;
  const text = [shown.body, shown.name, shown.topic].find(
    (value): value is string => typeof value === 'string'
  );
  return text ? trimReplyFromBody(text) : '';
};

type ResultRowProps = {
  room: Room;
  item: ResultItem;
  terms: string[];
  now: number;
  onOpen: (roomId: string, target: ResultTarget) => void;
};

/** A result: the sender's avatar, the sender and time, then the snippet with the match in mint. */
function ResultRowView({ room, item, terms, now, onOpen }: ResultRowProps) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const { t, i18n } = useTranslation();
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const { event } = item;
  const senderName =
    getMemberDisplayName(room, event.sender) ?? getMxIdLocalPart(event.sender) ?? event.sender;
  const avatarMxc = getMemberAvatarMxc(room, event.sender);
  const avatarSrc = avatarMxc
    ? mxcUrlToHttp(mx, avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  const target = resultTarget(event.event_id, event.content);
  const deleted = !!event.unsigned?.redacted_because;
  const parts = deleted ? [] : snippetParts(resultText(event.content), terms);
  const time = formatConversationTime(
    event.origin_server_ts,
    now,
    i18n.language,
    t('Phone.conversations.yesterday')
  );

  return (
    <button
      ref={ref}
      type="button"
      className={classNames(css.resultRow, rippleHost)}
      data-event-id={target.eventId}
      onPointerDown={onPointerDown}
      onClick={() => onOpen(room.roomId, target)}
    >
      <PhoneAvatar size={36} shape="circle">
        <UserAvatar
          userId={event.sender}
          src={avatarSrc}
          alt=""
          renderFallback={() => nameInitials(senderName)}
        />
      </PhoneAvatar>
      <span className={css.resultText}>
        <span className={css.resultLine}>
          <span className={css.sender}>{senderName}</span>
          <time className={css.time} dateTime={new Date(event.origin_server_ts).toISOString()}>
            {time}
          </time>
        </span>
        <span className={css.snippet}>
          {target.threadRootId && (
            <span className={css.threadIcon} role="img" aria-label={t('Phone.search.in_thread')}>
              <Icon src={Icons.Thread} size="Inherit" />
            </span>
          )}
          <span className={css.snippetText}>
            {deleted
              ? t('Phone.search.deleted')
              : parts.map((part, index) =>
                  part.match ? (
                    // Parts are fixed for a render; the index is their identity.
                    // eslint-disable-next-line react/no-array-index-key
                    <mark key={index} className={css.match}>
                      {part.text}
                    </mark>
                  ) : (
                    // eslint-disable-next-line react/no-array-index-key
                    <React.Fragment key={index}>{part.text}</React.Fragment>
                  )
                )}
          </span>
        </span>
      </span>
    </button>
  );
}

const ResultRow = memo(ResultRowView);

type ResultGroupProps = Omit<ResultRowProps, 'item'> & { items: ResultItem[] };

/** One room's results under its avatar and name; the section is named after the room. */
function ResultGroup({ room, items, terms, now, onOpen }: ResultGroupProps) {
  const nameId = useId();
  return (
    <section className={css.group} aria-labelledby={nameId}>
      <h2 className={css.groupHeader}>
        <RoomRowAvatar roomId={room.roomId} size={32} />
        <span id={nameId} className={css.groupName}>
          {room.name}
        </span>
      </h2>
      {items.map((item) => (
        <ResultRow
          key={resultTarget(item.event.event_id, item.event.content).eventId}
          room={room}
          item={item}
          terms={terms}
          now={now}
          onOpen={onOpen}
        />
      ))}
    </section>
  );
}

type RecentSearchesProps = {
  recent: string[];
  onRun: (term: string) => void;
  onClear: () => void;
};

function RecentSearches({ recent, onRun, onClear }: RecentSearchesProps) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <>
      <div className={css.sectionHeader}>
        <h2 id={labelId} className={css.sectionLabel}>
          {t('Phone.search.recent')}
        </h2>
        <button
          type="button"
          className={textButton}
          aria-label={t('Phone.search.clear_recent_label')}
          onClick={onClear}
        >
          {t('Phone.search.clear_recent')}
        </button>
      </div>
      <ul className={css.plainList} aria-labelledby={labelId}>
        {recent.map((term) => (
          <li key={term}>
            <button type="button" className={css.recentRow} onClick={() => onRun(term)}>
              <span className={css.recentIcon} aria-hidden>
                <Icon src={Icons.RecentClock} size="400" />
              </span>
              <span className={css.recentText}>{term}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Message search on the phone (`/home/search/`, `/:space/search/`), over Cinny's server search
 * (`useMessageSearch`). The query lives in the URL (`?term=`, replaced, not pushed), so back from
 * a result returns to the same results, and one back leaves Search. `?rooms=` (a room's "Search
 * in room") narrows it to those rooms until the chip is removed. Without it, every joined room
 * is searched; encrypted rooms are not, as the server cannot read them.
 */
export function PhoneSearch() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const { navigateRoom, getRoomNavigatePath } = useRoomNavigate();
  const now = useMinuteNow();
  const { recent, add: addRecent, clear: clearRecent } = useRecentSearches();
  const [searchParams, setSearchParams] = useSearchParams();
  const term = searchParams.get('term')?.trim() || undefined;
  const roomsParam = searchParams.get('rooms') ?? undefined;

  const scope = useMemo(() => {
    const ids = roomsParam
      ? decodeSearchParamValueArray(roomsParam).filter((id) => !!mx.getRoom(id))
      : [];
    return ids.length > 0 ? ids : undefined;
  }, [mx, roomsParam]);
  // Narrowed to rooms this account is no longer in: say so rather than search everywhere.
  const scopeLeft = !!roomsParam && !scope;

  const updateParams = useCallback(
    (change: (params: URLSearchParams) => void) =>
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          change(next);
          return next;
        },
        { replace: true }
      ),
    [setSearchParams]
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(term ?? '');
  useEffect(() => setDraft(term ?? ''), [term]);

  // A fresh search opens the keyboard; coming back to results does not cover them with it.
  const focusOnOpen = useRef(!term);
  useEffect(() => {
    if (focusOnOpen.current) inputRef.current?.focus();
  }, []);

  const run = (value: string) => {
    const next = value.trim();
    setDraft(next);
    if (!next) {
      updateParams((params) => params.delete('term'));
      return;
    }
    addRecent(next);
    updateParams((params) => params.set('term', next));
    // Hide the keyboard so the results have the screen.
    inputRef.current?.blur();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    run(draft);
  };

  const handleClear = () => {
    setDraft('');
    updateParams((params) => params.delete('term'));
    inputRef.current?.focus();
  };

  const searchParamsForQuery: MessageSearchParams = useMemo(
    () => ({ term, order: SearchOrderBy.Recent, rooms: scope }),
    [term, scope]
  );
  const searchMessages = useMessageSearch(searchParamsForQuery);
  // The key matches the desktop search's, so both read the same cache.
  const { status, data, refetch, isFetching, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      enabled: !!term && !scopeLeft,
      queryKey: ['search', term, searchParamsForQuery.order, scope, undefined],
      queryFn: ({ pageParam }) => searchMessages(pageParam),
      initialPageParam: '',
      getNextPageParam: (lastPage) => lastPage.nextToken,
    });

  const groups = useMemo(
    () =>
      groupByRoom(data?.pages.flatMap((page) => page.groups) ?? []).flatMap((group) => {
        const room = mx.getRoom(group.roomId);
        const items = dedupeByTarget(
          group.items,
          (item) => resultTarget(item.event.event_id, item.event.content).eventId
        );
        return room ? [{ room, items }] : [];
      }),
    [mx, data]
  );
  const terms = useMemo(
    () => highlightTerms(data?.pages.flatMap((page) => page.highlights) ?? [], term ?? ''),
    [data, term]
  );

  const open = useCallback(
    (roomId: string, target: ResultTarget) => {
      if (target.threadRootId) {
        navigate(roomThreadPath(getRoomNavigatePath(roomId), undefined, target.threadRootId));
      } else {
        navigateRoom(roomId, target.eventId);
      }
    },
    [navigate, navigateRoom, getRoomNavigatePath]
  );

  // Coming back from a result shows the results where they were left.
  const listRef = useRef<HTMLDivElement>(null);
  // Written on scroll without re-rendering; read once, for the results this screen opens on.
  const setScroll = useSetAtom(searchScrollAtom);
  const store = useStore();
  const saved = useRef(store.get(searchScrollAtom));
  const scrollKey = `${term ?? ''}\n${roomsParam ?? ''}`;
  // The query whose results were last placed: a new query starts at the top.
  const placed = useRef<string>();
  useLayoutEffect(() => {
    if (placed.current === scrollKey || groups.length === 0 || !listRef.current) return;
    placed.current = scrollKey;
    const { current } = saved;
    listRef.current.scrollTop = current?.query === scrollKey ? current.top : 0;
  }, [groups.length, scrollKey]);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    if (groups.length > 0) setScroll({ query: scrollKey, top: scrollTop });
    if (
      hasNextPage &&
      !isFetchingNextPage &&
      scrollHeight - scrollTop - clientHeight < LOAD_MORE_PX
    ) {
      fetchNextPage();
    }
  };

  const scopeLabel = useMemo(() => {
    if (scopeLeft) return t('Phone.search.scope_left');
    if (!scope) return undefined;
    if (scope.length === 1) {
      return t('Phone.search.scope_room', { room: mx.getRoom(scope[0])?.name ?? scope[0] });
    }
    return t('Phone.search.scope_rooms', { count: scope.length });
  }, [mx, scope, scopeLeft, t]);

  const field = (
    <form role="search" className={css.form} onSubmit={handleSubmit}>
      <input
        ref={inputRef}
        type="search"
        className={css.input}
        aria-label={t('Phone.search.field')}
        placeholder={t('Phone.search.field')}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      {draft && (
        <button
          type="button"
          className={css.clear}
          aria-label={t('Phone.search.clear')}
          onClick={handleClear}
        >
          <Icon src={Icons.Cross} size="300" />
        </button>
      )}
    </form>
  );

  const searching = !!term && !scopeLeft;
  // A retry after a failure shows the loading rows again, not the stale alert.
  const loading = searching && (status === 'pending' || (status === 'error' && isFetching));
  const failed = searching && status === 'error' && !isFetching;
  const noResults = searching && status === 'success' && groups.length === 0;

  return (
    <div className={css.screen} data-phone-search>
      <TopAppBar title={t('Phone.search.title')} onBack={back} field={field} />
      {scopeLabel && (
        <div className={css.scopeRow}>
          <button
            type="button"
            className={css.scopeChip}
            aria-label={t('Phone.search.scope_remove', { scope: scopeLabel })}
            onClick={() => updateParams((params) => params.delete('rooms'))}
          >
            <span className={css.scopeText}>{scopeLabel}</span>
            <Icon src={Icons.Cross} size="100" />
          </button>
        </div>
      )}
      <div ref={listRef} className={css.list} onScroll={handleScroll} aria-busy={loading}>
        {!term && recent.length > 0 && (
          <RecentSearches recent={recent} onRun={run} onClear={clearRecent} />
        )}
        {!term && recent.length === 0 && (
          <EmptyState
            icon={Icons.Search}
            title={t('Phone.search.start_title')}
            text={t('Phone.search.start_text')}
          />
        )}
        {term && scopeLeft && (
          <EmptyState
            icon={Icons.Search}
            title={t('Phone.search.scope_left_title')}
            text={t('Phone.search.scope_left_text')}
          />
        )}
        {loading && <SkeletonRows avatar="person" />}
        {failed && (
          <Notice
            action={
              <button type="button" className={textButton} onClick={() => refetch()}>
                {t('Phone.common.try_again')}
              </button>
            }
          >
            {t('Phone.search.error')}
          </Notice>
        )}
        {noResults && (
          <EmptyState
            icon={Icons.Search}
            title={t('Phone.search.empty_title', { term })}
            text={t('Phone.search.empty_text')}
          />
        )}
        {groups.map(({ room, items }) => (
          <ResultGroup
            key={room.roomId}
            room={room}
            items={items}
            terms={terms}
            now={now}
            onOpen={open}
          />
        ))}
        {isFetchingNextPage && (
          <div className={css.more}>
            <Spinner variant="Secondary" size="400" aria-label={t('Phone.search.loading_more')} />
          </div>
        )}
      </div>
    </div>
  );
}

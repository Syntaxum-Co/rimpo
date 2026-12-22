import { InfiniteData, useInfiniteQuery } from '@tanstack/react-query';
import { MatrixClient, Method } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { DirectoryFilter, DirectoryRoom, directoryRoomTypes } from '../data/explore';

const PAGE_SIZE = 30;

type PublicRooms = Awaited<ReturnType<MatrixClient['publicRooms']>>;

export type Directory = {
  rooms: DirectoryRoom[];
  status: 'loading' | 'ready' | 'error';
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
};

/**
 * A server's public rooms (`POST /publicRooms`, as the desktop Explore asks for them), a page
 * at a time as the list is scrolled.
 */
export const useDirectory = (server: string, term: string, filter: DirectoryFilter): Directory => {
  const mx = useMatrixClient();
  const query = useInfiniteQuery<
    PublicRooms,
    Error,
    InfiniteData<PublicRooms>,
    string[],
    string | undefined
  >({
    queryKey: ['explore', 'directory', server, term, filter],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      mx.http.authedRequest<PublicRooms>(
        Method.Post,
        '/publicRooms',
        { server },
        {
          limit: PAGE_SIZE,
          since: pageParam,
          filter: {
            generic_search_term: term || undefined,
            room_types: directoryRoomTypes(filter),
          },
        }
      ),
    getNextPageParam: (page) => page.next_batch || undefined,
    retry: false,
  });

  let status: Directory['status'] = 'ready';
  if (query.isPending) status = 'loading';
  else if (query.isError && !query.data) status = 'error';

  const { hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query;
  return {
    rooms: query.data?.pages.flatMap((page) => page.chunk) ?? [],
    status,
    hasMore: hasNextPage,
    loadingMore: isFetchingNextPage,
    loadMore: () => {
      if (hasNextPage && !isFetchingNextPage) fetchNextPage();
    },
    retry: () => {
      refetch();
    },
  };
};

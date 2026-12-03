import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { atom, useSetAtom } from 'jotai';

const THREAD_PARAM = 'thread';
const THREAD_LIST_PARAM = 'threads';

export type ThreadListFilter = 'all' | 'mine';

/** Root ID of a thread whose composer should take focus once its panel renders. */
export const threadComposerFocusAtom = atom<string | undefined>(undefined);

const isEventId = (value: string | null): value is string =>
  typeof value === 'string' && /^\$\S{1,254}$/.test(value);

/**
 * Thread panel state lives in the URL (`?thread=$root` or `?threads=all|mine`) so a
 * thread can be shared as a link and survives a reload.
 */
export const useThreadParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const setComposerFocus = useSetAtom(threadComposerFocusAtom);

  const threadParam = searchParams.get(THREAD_PARAM);
  const threadId = isEventId(threadParam) ? threadParam : undefined;
  const listParam = searchParams.get(THREAD_LIST_PARAM);
  const threadList: ThreadListFilter | undefined =
    listParam === 'all' || listParam === 'mine' ? listParam : undefined;

  const openThread = useCallback(
    (rootId: string, focusComposer = false) => {
      setComposerFocus(focusComposer ? rootId : undefined);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(THREAD_PARAM, rootId);
        next.delete(THREAD_LIST_PARAM);
        return next;
      });
    },
    [setSearchParams, setComposerFocus]
  );

  const openThreadList = useCallback(
    (filter: ThreadListFilter = 'all') => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(THREAD_LIST_PARAM, filter);
        next.delete(THREAD_PARAM);
        return next;
      });
    },
    [setSearchParams]
  );

  const closeThreadPanel = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete(THREAD_PARAM);
      next.delete(THREAD_LIST_PARAM);
      return next;
    });
  }, [setSearchParams]);

  return { threadId, threadList, openThread, openThreadList, closeThreadPanel };
};

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { MatrixClient } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { EventRef, NOTE_PAGES, writeList } from './accountList';
import { NOTE_KEY } from './dayMessages';
import { readNote } from './noteDoc';
import type { NoteSession } from './noteSession';
import {
  forgetNote,
  isNewNote,
  NotePage,
  OpenNote,
  openNotesOf,
  restoreNotes,
  startNote,
} from './openNotes';
import { loadPersonal, personalQueryKey } from './personalMessages';
import { useAccountList } from './useAccountList';

export const personalQuery = (mx: MatrixClient, ref: EventRef) => ({
  queryKey: personalQueryKey(ref),
  queryFn: () => loadPersonal(mx, ref),
  // What changes later arrives over sync.
  staleTime: Infinity,
  gcTime: Infinity,
});

/** The pages being written, kept up to date with what becomes of them. */
export const useOpenNotes = () => {
  const notes = openNotesOf(useMatrixClient());
  useSyncExternalStore(
    useCallback(
      (listener) => {
        notes.listeners.add(listener);
        return () => notes.listeners.delete(listener);
      },
      [notes]
    ),
    () => notes.version
  );
  return notes;
};

/** The person's pages, the last changed first. */
export const useNotePages = () => {
  const mx = useMatrixClient();
  const refs = useAccountList(NOTE_PAGES);
  const { all, hidden } = useOpenNotes();
  const answers = useQueries({ queries: refs.map((ref) => personalQuery(mx, ref)) });

  const pages: NotePage[] = [];
  let loading = 0;
  let unread = 0;
  answers.forEach(({ data, isPending, isError }, index) => {
    if (hidden.has(refs[index].event_id)) return;
    if (isPending) loading += 1;
    else if (isError || data?.state === 'locked') unread += 1;
    if (!data?.message) return;
    const { content, version, ts, original } = data.message;
    const copyOf = original[NOTE_KEY]?.copy_of;
    pages.push({ ref: refs[index], doc: readNote(content), version, ts, copyOf });
  });
  pages.sort((a, b) => b.ts - a.ts);

  // Deleted in the conversation, or in another app: the list forgets them.
  const gone = refs.filter((_, index) => answers[index]?.data?.state === 'gone');
  const goneKey = gone.map(({ event_id: id }) => id).join(' ');
  useEffect(() => {
    gone.forEach((ref) => {
      all.find(({ session }) => session.get().ref?.event_id === ref.event_id)?.session.detach();
      writeList(mx, NOTE_PAGES, { remove: ref }).catch(() => undefined);
    });
    // `gone` is a new list on every render; its IDs say whether it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, goneKey]);

  return {
    pages,
    loading,
    /** Pages this device couldn't get or read. */
    unread,
    retry: () =>
      answers.forEach(({ refetch, isError, data }) => {
        if (isError || data?.state === 'locked') refetch();
      }),
  };
};

/** The page being written at an address: a known one, or a new one. */
export const useNoteSession = (noteId: string | undefined, pages: NotePage[]) => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const { ready } = useOpenNotes();
  const page = pages.find(({ ref }) => ref.event_id === noteId);
  const known = !!noteId && ready && (isNewNote(noteId) || !!page);

  useEffect(() => {
    restoreNotes(mx, client);
  }, [mx, client]);

  const open = useMemo((): OpenNote | undefined => {
    if (!noteId || !ready) return undefined;
    return (
      openNotesOf(mx).all.find(
        ({ id, session }) => id === noteId || session.get().ref?.event_id === noteId
      ) ?? (known ? startNote(mx, client, noteId, page) : undefined)
    );
    // The page's text only matters for the first render; what changes later arrives below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, client, noteId, ready, known]);

  useEffect(() => {
    if (page) open?.session.arrived(page.version, page.doc);
  }, [open, page]);

  const copies = pages.flatMap(({ copyOf }) => copyOf ?? []).join(' ');
  useEffect(() => {
    if (copies) open?.session.copiesOf(copies.split(' '));
  }, [open, copies]);

  // Leaving saves; once nothing is left to save, the page is forgotten here.
  useEffect(() => {
    if (!open) return undefined;
    open.shown += 1;
    return () => {
      open.shown -= 1;
      open.session.save().then(() => forgetNote(mx, open));
    };
  }, [mx, open]);

  return open;
};

const nothing = () => () => undefined;
export const useNoteSnapshot = (session: NoteSession | undefined) =>
  useSyncExternalStore(session?.subscribe ?? nothing, session?.get ?? (() => undefined));

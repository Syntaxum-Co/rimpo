import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueries, useQueryClient, QueryClient } from '@tanstack/react-query';
import type { MatrixClient } from 'matrix-js-sdk';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { openNotesRoom } from '../notes/notesRoom';
import { AccountListError, EventRef, NOTE_PAGES, parseList, writeList } from './accountList';
import {
  contentBytes,
  editContent,
  MAX_CONTENT_BYTES,
  noteContent,
  NoteDoc,
  readNote,
} from './noteDoc';
import { NotesFullError, NoteTooLongError } from './noteErrors';
import { NoteSession, NoteStore } from './noteSession';
import { changePersonal, createPersonal, loadPersonal, personalQueryKey } from './personalMessages';
import { useAccountList } from './useAccountList';

export type NotePage = { ref: EventRef; doc: NoteDoc; version: string; ts: number };

export const personalQuery = (mx: MatrixClient, ref: EventRef) => ({
  queryKey: personalQueryKey(ref),
  queryFn: () => loadPersonal(mx, ref),
  // What changes later arrives over sync.
  staleTime: Infinity,
  gcTime: Infinity,
});

/** The person's pages, the last changed first. */
export const useNotePages = () => {
  const mx = useMatrixClient();
  const refs = useAccountList(NOTE_PAGES);
  const answers = useQueries({ queries: refs.map((ref) => personalQuery(mx, ref)) });

  const pages: NotePage[] = [];
  let loading = 0;
  let unread = 0;
  answers.forEach(({ data, isPending, isError }, index) => {
    if (isPending) loading += 1;
    else if (isError || data?.state === 'locked') unread += 1;
    if (!data?.message) return;
    const { content, version, ts } = data.message;
    pages.push({ ref: refs[index], doc: readNote(content), version, ts });
  });
  pages.sort((a, b) => b.ts - a.ts);

  // Deleted in the conversation, or in another app: the list forgets them.
  const gone = refs.filter((_, index) => answers[index]?.data?.state === 'gone');
  const goneKey = gone.map(({ event_id: id }) => id).join(' ');
  useEffect(() => {
    gone.forEach((ref) => writeList(mx, NOTE_PAGES, { remove: ref }).catch(() => undefined));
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

const makeStore = (
  mx: MatrixClient,
  client: QueryClient,
  words: () => { room: string; untitled: string }
): NoteStore => {
  // Written, but not in the account's list yet: a second try finishes it instead of writing two.
  let unlisted: EventRef | undefined;
  const build = (doc: NoteDoc) => {
    const content = noteContent(doc, words().untitled);
    if (contentBytes(content) > MAX_CONTENT_BYTES) throw new NoteTooLongError();
    return content;
  };
  const change = (ref: EventRef, doc: NoteDoc): Promise<string> => {
    const content = build(doc);
    const summary = doc.title.trim() || words().untitled;
    return changePersonal(mx, client, ref, editContent(ref.event_id, content, summary), content);
  };
  return {
    change: async (ref, doc) => change(ref, doc),
    create: async (doc) => {
      const listed = parseList(NOTE_PAGES, mx.getAccountData(NOTE_PAGES.type as any)?.getContent());
      if (listed.length >= NOTE_PAGES.max) throw new NotesFullError();
      let version: string;
      if (unlisted) version = await change(unlisted, doc);
      else {
        const content = build(doc);
        const roomId = await openNotesRoom(mx, words().room);
        unlisted = await createPersonal(mx, client, roomId, content);
        version = unlisted.event_id;
      }
      const ref = unlisted;
      try {
        await writeList(mx, NOTE_PAGES, { set: ref });
      } catch (error) {
        if (error instanceof AccountListError && error.reason === 'full') {
          throw new NotesFullError();
        }
        throw error;
      }
      unlisted = undefined;
      return { ref, version };
    },
  };
};

/* Pages being written outlive the screen: leaving one saves what is left of it. */
type Open = { id: number; session: NoteSession };
const opened = new WeakMap<MatrixClient, Open[]>();
let nextId = 0;

const sessionsOf = (mx: MatrixClient): Open[] => {
  const all = opened.get(mx) ?? [];
  opened.set(mx, all);
  return all;
};

/** Whether text is still on its way to the server. */
export const hasUnsavedNotes = (mx: MatrixClient): boolean =>
  sessionsOf(mx).some(({ session }) => session.unsaved);

const wordsOf = (t: TFunction) => () => ({
  room: t('Notes.title'),
  untitled: t('Day.notes.untitled'),
});

/** The page being written at an address: a known one, or `new`. */
export const useNoteSession = (noteId: string | undefined, page: NotePage | undefined) => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const { t } = useTranslation();
  const ready = noteId === 'new' || !!page;

  const open = useMemo((): Open | undefined => {
    if (!noteId) return undefined;
    const all = sessionsOf(mx);
    const known = all.find(({ session }) => {
      const { ref } = session.get();
      return noteId === 'new' ? !ref : ref?.event_id === noteId;
    });
    if (known) return known;
    if (!ready) return undefined;
    nextId += 1;
    const created = {
      id: nextId,
      session: new NoteSession(makeStore(mx, client, wordsOf(t)), page),
    };
    all.push(created);
    return created;
    // The page's text only matters for the first render; what changes later arrives below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, client, noteId, ready]);

  useEffect(() => {
    if (page) open?.session.arrived(page.version, page.doc);
  }, [open, page]);

  // Leaving saves; once nothing is left to save, the page is forgotten here.
  useEffect(() => {
    if (!open) return undefined;
    return () => {
      const { session } = open;
      const forget = () => {
        const all = sessionsOf(mx);
        const index = all.indexOf(open);
        if (index >= 0 && !session.unsaved) all.splice(index, 1);
      };
      session.save().then(forget);
    };
  }, [mx, open]);

  return open;
};

const nothing = () => () => undefined;
export const useNoteSnapshot = (session: NoteSession | undefined) =>
  useSyncExternalStore(session?.subscribe ?? nothing, session?.get ?? (() => undefined));

/** Deletes a page, and writes it again if that is taken back. */
export const useNoteActions = () => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const { t } = useTranslation();

  const remove = useCallback(
    async (ref: EventRef) => {
      const all = sessionsOf(mx);
      const index = all.findIndex(({ session }) => session.get().ref?.event_id === ref.event_id);
      if (index >= 0) {
        all[index].session.close();
        all.splice(index, 1);
      }
      await mx.redactEvent(ref.room_id, ref.event_id);
      await writeList(mx, NOTE_PAGES, { remove: ref });
    },
    [mx]
  );
  const write = useCallback(
    async (doc: NoteDoc) => (await makeStore(mx, client, wordsOf(t)).create(doc)).ref,
    [mx, client, t]
  );
  return { remove, write };
};

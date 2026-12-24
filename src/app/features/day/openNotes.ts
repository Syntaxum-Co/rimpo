import i18n from 'i18next';
import type { QueryClient } from '@tanstack/react-query';
import type { IContent, MatrixClient } from 'matrix-js-sdk';
import { openNotesRoom } from '../notes/notesRoom';
import { AccountListError, EventRef, NOTE_PAGES, currentList, writeList } from './accountList';
import { NOTE_KEY } from './dayMessages';
import {
  contentBytes,
  editContent,
  isEmptyDoc,
  MAX_CONTENT_BYTES,
  noteContent,
  NoteDoc,
  readNote,
  sameDoc,
} from './noteDoc';
import { draftsWritten, dropDraft, putDraft, readDrafts } from './noteDrafts';
import { NotesFullError, NoteTooLongError } from './noteErrors';
import { NoteDraft, NoteSession, NoteStore, NoteStoreState } from './noteSession';
import { changePersonal, createPersonal, editReplacedBy, newTxnId } from './personalMessages';

export type NotePage = {
  ref: EventRef;
  doc: NoteDoc;
  version: string;
  ts: number;
  /** The change whose text this page saved from being overwritten. */
  copyOf?: string;
};

const NEW = 'new';
/** How long typing goes on before the text is written on the device. */
const KEEP_MS = 300;
/** The keys of another device's change may be on their way. */
const KEY_TRIES = 8;

let made = 0;
/** The address of a page that isn't written yet. */
export const newNoteId = (): string => {
  made += 1;
  return `${NEW}-${Date.now().toString(36)}-${made}`;
};
export const isNewNote = (id: string): boolean => id.startsWith(NEW);

const makeStore = (
  mx: MatrixClient,
  client: QueryClient,
  state: NoteStoreState = { tried: [] }
): NoteStore => {
  const untitled = () => i18n.t('Day.notes.untitled');
  const build = (doc: NoteDoc) => {
    const content = noteContent(doc, untitled());
    if (contentBytes(content) > MAX_CONTENT_BYTES) throw new NoteTooLongError();
    return content;
  };
  const change = (ref: EventRef, doc: NoteDoc): Promise<string> => {
    const content = build(doc);
    const edit = editContent(ref.event_id, content, doc.title.trim() || untitled());
    const txnId = newTxnId();
    state.tried.push(txnId);
    return changePersonal(mx, client, ref, edit, content, txnId);
  };
  /** A second try finishes the page in `progress` instead of writing two. */
  const list = async (content: IContent, progress: Pick<NoteStoreState, 'unlisted'>) => {
    const listed = currentList(mx, NOTE_PAGES);
    if (listed.length >= NOTE_PAGES.max) throw new NotesFullError();
    if (!progress.unlisted) {
      const roomId = await openNotesRoom(mx, i18n.t('SelfChat.title'));
      Object.assign(progress, { unlisted: await createPersonal(mx, client, roomId, content) });
    }
    const ref = progress.unlisted as EventRef;
    try {
      await writeList(mx, NOTE_PAGES, { set: ref });
    } catch (error) {
      if (error instanceof AccountListError && error.reason === 'full') throw new NotesFullError();
      throw error;
    }
    Object.assign(progress, { unlisted: undefined });
    return ref;
  };
  const copy: Pick<NoteStoreState, 'unlisted'> = {};
  let locked = 0;
  return {
    state,
    change: async (ref, doc) => change(ref, doc),
    create: async (doc) => {
      const content = build(doc);
      const version = state.unlisted && (await change(state.unlisted, doc));
      const ref = await list(content, state);
      return { ref, version: version ?? ref.event_id };
    },
    rescue: async (ref, { version, base }, doc) => {
      const lost = await editReplacedBy(mx, client, ref, version, base, state.tried);
      if (!lost) return false;
      if (!lost.content) {
        locked += 1;
        if (locked < KEY_TRIES) throw new Error('The other change is not readable yet');
        return false;
      }
      const theirs = readNote(lost.content);
      if (sameDoc(theirs, doc)) return false;
      const content = noteContent(theirs, untitled());
      Object.assign(content[NOTE_KEY], { copy_of: lost.id });
      await list(content, copy);
      return true;
    },
  };
};

/** A page being written. It outlives the screen: leaving one saves what is left of it. */
export type OpenNote = { id: string; session: NoteSession; shown: number };
type OpenNotes = {
  all: OpenNote[];
  /** Pages being deleted. */
  hidden: Set<string>;
  /** The last one deleted, until the list says so. */
  removed?: NoteDoc;
  /** Whether what an earlier run left was read. */
  ready: boolean;
  restoring: boolean;
  version: number;
  listeners: Set<() => void>;
};
const opened = new WeakMap<MatrixClient, OpenNotes>();

export const openNotesOf = (mx: MatrixClient): OpenNotes => {
  const known = opened.get(mx);
  if (known) return known;
  const notes = {
    all: [],
    hidden: new Set<string>(),
    ready: false,
    restoring: false,
    version: 0,
    listeners: new Set<() => void>(),
  };
  opened.set(mx, notes);
  return notes;
};

const announce = (mx: MatrixClient) => {
  const notes = openNotesOf(mx);
  notes.version += 1;
  notes.listeners.forEach((listener) => listener());
};

/** Not worth a line in the list: nothing was written. */
export const isBlankNote = ({ session }: OpenNote): boolean => {
  const { ref, doc } = session.get();
  return !ref && isEmptyDoc(doc);
};

// Each tab writes its own drafts. A lock that ends with the tab tells the others it is there.
const tab = `rimpo-notes-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let locking: Promise<void> | undefined;
const holdTab = (): Promise<void> => {
  locking ??= new Promise((resolve) => {
    navigator.locks.request(tab, () => {
      resolve();
      return new Promise<never>(() => {
        // Held until the tab ends.
      });
    });
  });
  return locking;
};

const flushes = new WeakMap<OpenNote, () => void>();

export const forgetNote = (mx: MatrixClient, open: OpenNote) => {
  const notes = openNotesOf(mx);
  if (open.shown > 0 || open.session.pending || !notes.all.includes(open)) return;
  notes.all = notes.all.filter((each) => each !== open);
  announce(mx);
};

export const startNote = (
  mx: MatrixClient,
  client: QueryClient,
  id: string,
  page?: NotePage,
  draft?: NoteDraft
): OpenNote => {
  const notes = openNotesOf(mx);
  const user = mx.getSafeUserId();
  const session = new NoteSession(makeStore(mx, client, draft?.store), page, draft);
  const open: OpenNote = { id, session, shown: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let kept = !!draft;
  let { status } = session.get();
  const flush = () => {
    clearTimeout(timer);
    if (session.pending) {
      kept = true;
      putDraft(user, { ...session.draft(), id, tab });
    } else if (kept) {
      kept = false;
      dropDraft(user, id);
    }
  };
  flushes.set(open, flush);
  session.subscribe(() => {
    clearTimeout(timer);
    // Typing waits a moment; what became of a save doesn't.
    if (session.get().status !== status || !session.pending) flush();
    else timer = setTimeout(flush, KEEP_MS);
    status = session.get().status;
    announce(mx);
    if (!session.pending) forgetNote(mx, open);
  });
  notes.all = [...notes.all, open];
  if (draft) flush();
  if (draft && !session.pending) forgetNote(mx, open);
  return open;
};

/** Goes on with what an earlier run of the app could not save. */
export const restoreNotes = async (mx: MatrixClient, client: QueryClient): Promise<void> => {
  const notes = openNotesOf(mx);
  if (notes.restoring) return;
  notes.restoring = true;
  const user = mx.getSafeUserId();
  /** Takes over what a tab left, once it ended. */
  const takeOver = (from: string) =>
    navigator.locks.request(from, async () => {
      (await readDrafts(user))
        .filter((draft) => draft.tab === from)
        .forEach((draft) => startNote(mx, client, draft.id, undefined, draft));
      await draftsWritten();
    });
  try {
    await holdTab();
    const { held = [] } = await navigator.locks.query();
    const drafts = await readDrafts(user);
    const others = [...new Set(drafts.map((draft) => draft.tab))].filter((each) => each !== tab);
    await Promise.all(
      others.map((each) => {
        const taken = takeOver(each).catch(() => undefined);
        // One that is still open may stay so for long.
        return held.some(({ name }) => name === each) ? undefined : taken;
      })
    );
  } catch {
    // Without storage there is nothing to go on with.
  }
  notes.ready = true;
  announce(mx);
};

/** Saves the pages written here whatever screen is open, and those an earlier run left. */
export const watchNotes = (mx: MatrixClient, client: QueryClient): (() => void) => {
  const save = () =>
    openNotesOf(mx).all.forEach((open) => {
      flushes.get(open)?.();
      open.session.save();
    });
  const warn = (evt: BeforeUnloadEvent) => {
    if (openNotesOf(mx).all.some(({ session }) => session.unsaved)) evt.preventDefault();
  };
  // The app may not come back.
  const leave = () => {
    if (document.visibilityState === 'hidden') save();
  };
  restoreNotes(mx, client);
  window.addEventListener('beforeunload', warn);
  window.addEventListener('online', save);
  document.addEventListener('visibilitychange', leave);
  return () => {
    window.removeEventListener('beforeunload', warn);
    window.removeEventListener('online', save);
    document.removeEventListener('visibilitychange', leave);
  };
};

/** What was deleted and not said yet. */
export const takeRemoved = (mx: MatrixClient): NoteDoc | undefined => {
  const notes = openNotesOf(mx);
  const { removed } = notes;
  notes.removed = undefined;
  return removed;
};

/** Deletes a page. It is out of the list at once, and back in it if that fails. */
export const removeNote = async (mx: MatrixClient, open: OpenNote): Promise<void> => {
  const notes = openNotesOf(mx);
  const { session } = open;
  const id = session.get().ref?.event_id;
  if (id) notes.hidden.add(id);
  notes.all = notes.all.filter((each) => each !== open);
  notes.removed = session.get().doc;
  session.close();
  flushes.get(open)?.();
  announce(mx);
  const ref = await session.message();
  if (ref) {
    notes.hidden.add(ref.event_id);
    try {
      await mx.redactEvent(ref.room_id, ref.event_id);
    } catch (error) {
      notes.hidden.delete(ref.event_id);
      session.reopen();
      if (session.pending) notes.all = [...notes.all, open];
      announce(mx);
      throw error;
    }
    // A page that is gone leaves the list later if this fails.
    writeList(mx, NOTE_PAGES, { remove: ref }).catch(() => undefined);
  }
};

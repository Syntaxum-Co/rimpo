import type { EventRef } from './accountList';
import { NotesFullError, NoteTooLongError } from './noteErrors';
import { emptyDoc, isEmptyDoc, NoteDoc, sameDoc } from './noteDoc';

/** How long after the last key a page is saved. Each save is one event in the person's room. */
const PAUSE_MS = 2500;
/** Typing without a pause is saved this often. */
const LONGEST_MS = 20_000;
const RETRY_MS = 15_000;

export type NoteStatus = 'new' | 'saved' | 'waiting' | 'saving' | 'failed' | 'too_long' | 'full';

/** What a store has to remember between two tries. */
export type NoteStoreState = {
  /** Written, but not in the account's list yet. */
  unlisted?: EventRef;
  /** Changes sent without an answer: they may have arrived. */
  tried: string[];
};
/** A change of this page, still to be compared with what was there before it. */
type Check = { version: string; base?: string };

/** All that is needed to go on with a page later. */
export type NoteDraft = {
  doc: NoteDoc;
  saved?: NoteDoc;
  ref?: EventRef;
  base?: string;
  check?: Check;
  store?: NoteStoreState;
};

export type NoteStore = {
  state: NoteStoreState;
  /** Writes a new page. */
  create: (doc: NoteDoc) => Promise<{ ref: EventRef; version: string }>;
  /** Changes a page; answers with the event that did. */
  change: (ref: EventRef, doc: NoteDoc) => Promise<string>;
  /**
   * Looks for a text of another device that the change took the place of, and makes it a page of
   * its own. Answers whether there was one.
   */
  rescue: (ref: EventRef, check: Check, doc: NoteDoc) => Promise<boolean>;
};

export type NoteSnapshot = {
  ref?: EventRef;
  status: NoteStatus;
  savedAt?: number;
  /** Two devices changed the page at once, so one of the texts became a page of its own. */
  copied: boolean;
  /** Goes up when the text was replaced by another device's, for the editor to show it. */
  revision: number;
  doc: NoteDoc;
};

/**
 * One page being written. It outlives the screen: leaving saves what is left. When another
 * device changed the page while there is unsaved text here, neither is lost: what is here goes
 * to a new page. When the other change is only found after saving, it goes to a new page instead.
 */
export class NoteSession {
  private snapshot: NoteSnapshot;

  private saved: NoteDoc;

  /** The version this text was written on top of. */
  private base?: string;

  /** What another device wrote, not taken yet. */
  private theirs?: { version: string; doc: NoteDoc };

  private check?: Check;

  private own = new Set<string>();

  private listeners = new Set<() => void>();

  private timer?: ReturnType<typeof setTimeout>;

  private waitingSince?: number;

  private running?: Promise<void>;

  private closed = false;

  constructor(
    private store: NoteStore,
    page?: { ref: EventRef; version: string; doc: NoteDoc },
    draft?: NoteDraft
  ) {
    this.saved = draft?.saved ?? page?.doc ?? emptyDoc();
    this.base = draft?.base ?? page?.version;
    this.check = draft?.check;
    if (this.check) this.own.add(this.check.version);
    const ref = draft?.ref ?? page?.ref;
    this.snapshot = {
      ref,
      status: ref ? 'saved' : 'new',
      copied: false,
      revision: 0,
      doc: draft?.doc ?? this.saved,
    };
    if (this.unsaved) this.write(this.snapshot.doc);
    else if (this.check) this.saveIn(0);
  }

  draft(): NoteDraft {
    const { doc, ref } = this.snapshot;
    const { saved, base, check } = this;
    return { doc, saved, ref, base, check, store: this.store.state };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get = (): NoteSnapshot => this.snapshot;

  get unsaved(): boolean {
    return !this.closed && !sameDoc(this.snapshot.doc, this.saved);
  }

  /** Whether there is something left to do, with the text or after it. */
  get pending(): boolean {
    return this.unsaved || (!this.closed && !!this.check);
  }

  private set(next: Partial<NoteSnapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((listener) => listener());
  }

  /** The text changed here. */
  write(doc: NoteDoc) {
    if (this.closed) return;
    this.set({ doc });
    if (!this.unsaved) {
      clearTimeout(this.timer);
      this.waitingSince = undefined;
      if (this.snapshot.status === 'waiting') {
        this.set({ status: this.snapshot.ref ? 'saved' : 'new' });
      }
      return;
    }
    this.waitingSince ??= Date.now();
    if (this.snapshot.status !== 'saving') this.set({ status: 'waiting' });
    this.saveIn(Math.max(0, Math.min(PAUSE_MS, this.waitingSince + LONGEST_MS - Date.now())));
  }

  private saveIn(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), ms);
  }

  /** The page as it now is on the server. */
  arrived(version: string, doc: NoteDoc) {
    if (this.closed || version === this.base || this.own.has(version)) return;
    if (this.running || (this.unsaved && !sameDoc(doc, this.snapshot.doc))) {
      this.theirs = { version, doc };
      return;
    }
    this.theirs = undefined;
    // What was sent from here before the app closed, for one.
    if (this.unsaved) {
      clearTimeout(this.timer);
      this.waitingSince = undefined;
      this.base = version;
      this.saved = doc;
      this.set({ status: 'saved' });
      return;
    }
    this.base = version;
    this.saved = doc;
    this.set({ doc, revision: this.snapshot.revision + 1, status: 'saved' });
  }

  /** Pages made of a text that was overwritten, by the change that wrote it. */
  copiesOf(versions: string[]) {
    if (!this.snapshot.copied && versions.some((version) => this.own.has(version))) {
      this.set({ copied: true });
    }
  }

  /** Saves what is left, now. */
  async save(): Promise<void> {
    clearTimeout(this.timer);
    while (this.running) {
      // Only one save at a time, each on top of the last.
      // eslint-disable-next-line no-await-in-loop
      await this.running;
    }
    if (!this.pending) return;
    // A page starts with its first letter.
    if (!this.snapshot.ref && isEmptyDoc(this.snapshot.doc)) return;
    this.running = this.saveOnce();
    await this.running;
    this.running = undefined;
    if (this.closed) return;
    if (this.unsaved && this.snapshot.status === 'saved') this.write(this.snapshot.doc);
    else if (!this.unsaved && this.theirs) this.arrived(this.theirs.version, this.theirs.doc);
  }

  private async settle(): Promise<void> {
    const { ref } = this.snapshot;
    if (!this.check || !ref) return;
    const copied = await this.store.rescue(ref, this.check, this.saved);
    this.check = undefined;
    this.store.state.tried = [];
    this.set({ copied: copied || this.snapshot.copied });
  }

  private async saveOnce(): Promise<void> {
    if (this.unsaved) this.set({ status: 'saving' });
    try {
      // The change before this one first: the next hides what it replaced.
      await this.settle();
      if (this.unsaved && !this.closed) await this.put();
      await this.settle();
    } catch (error) {
      if (error instanceof NoteTooLongError) this.set({ status: 'too_long' });
      else if (error instanceof NotesFullError) this.set({ status: 'full' });
      else if (this.unsaved) this.set({ status: 'failed' });
      const waits = error instanceof NoteTooLongError || error instanceof NotesFullError;
      if (!this.closed && (!waits || this.check)) this.saveIn(RETRY_MS);
    }
  }

  private async put(): Promise<void> {
    const { doc, ref } = this.snapshot;
    this.waitingSince = undefined;
    if (ref && !this.theirs) {
      const version = await this.store.change(ref, doc);
      this.own.add(version);
      this.check = { version, base: this.base };
      this.base = version;
      this.saved = doc;
      // It came while this was being sent; which of the two is the last is found out next.
      this.theirs = undefined;
      this.set({ status: 'saved', savedAt: Date.now() });
      return;
    }
    const created = await this.store.create(doc);
    this.own.add(created.version);
    this.base = created.version;
    this.saved = doc;
    const copied = !!this.theirs;
    this.theirs = undefined;
    this.set({
      status: 'saved',
      savedAt: Date.now(),
      ref: created.ref,
      copied: copied || this.snapshot.copied,
    });
  }

  /** The page is being deleted: nothing may bring it back. */
  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }

  /** The page was deleted elsewhere: what was not saved becomes a new one. */
  detach() {
    if (!this.unsaved) return;
    this.saved = emptyDoc();
    this.base = undefined;
    this.check = undefined;
    this.theirs = undefined;
    this.set({ ref: undefined });
    this.write(this.snapshot.doc);
  }

  /** The message of the page, once what is being sent has arrived or failed. */
  async message(): Promise<EventRef | undefined> {
    await this.running;
    return this.snapshot.ref ?? this.store.state.unlisted;
  }

  /** It couldn't be deleted: what was not saved still has to be. */
  reopen() {
    this.closed = false;
    if (this.unsaved) this.write(this.snapshot.doc);
    else if (this.check) this.saveIn(0);
  }
}

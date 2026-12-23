import type { EventRef } from './accountList';
import { NotesFullError, NoteTooLongError } from './noteErrors';
import { emptyDoc, isEmptyDoc, NoteDoc, sameDoc } from './noteDoc';

/** How long after the last key a page is saved. Each save is one event in the person's room. */
const PAUSE_MS = 2500;
/** Typing without a pause is saved this often. */
const LONGEST_MS = 20_000;
const RETRY_MS = 15_000;

export type NoteStatus = 'new' | 'saved' | 'waiting' | 'saving' | 'failed' | 'too_long' | 'full';

export type NoteStore = {
  /** Writes a new page. */
  create: (doc: NoteDoc) => Promise<{ ref: EventRef; version: string }>;
  /** Changes a page; answers with the event that did. */
  change: (ref: EventRef, doc: NoteDoc) => Promise<string>;
};

export type NoteSnapshot = {
  ref?: EventRef;
  status: NoteStatus;
  savedAt?: number;
  /** Another device changed the page meanwhile, so this text became a page of its own. */
  copied: boolean;
  /** Goes up when the text was replaced by another device's, for the editor to show it. */
  revision: number;
  doc: NoteDoc;
};

/**
 * One page being written. It outlives the screen: leaving saves what is left. When another
 * device changed the page while there is unsaved text here, neither is lost: what is here goes
 * to a new page.
 */
export class NoteSession {
  private snapshot: NoteSnapshot;

  private saved: NoteDoc;

  /** The version this text was written on top of. */
  private base?: string;

  /** What another device wrote, not taken yet. */
  private theirs?: { version: string; doc: NoteDoc };

  private own = new Set<string>();

  private listeners = new Set<() => void>();

  private timer?: ReturnType<typeof setTimeout>;

  private waitingSince?: number;

  private running?: Promise<void>;

  private closed = false;

  constructor(private store: NoteStore, page?: { ref: EventRef; version: string; doc: NoteDoc }) {
    this.saved = page?.doc ?? emptyDoc();
    this.base = page?.version;
    this.snapshot = {
      ref: page?.ref,
      status: page ? 'saved' : 'new',
      copied: false,
      revision: 0,
      doc: this.saved,
    };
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
    if (this.unsaved || this.running) {
      this.theirs = { version, doc };
      return;
    }
    this.base = version;
    this.saved = doc;
    this.set({ doc, revision: this.snapshot.revision + 1, status: 'saved' });
  }

  /** Saves what is left, now. */
  async save(): Promise<void> {
    clearTimeout(this.timer);
    while (this.running) {
      // Only one save at a time, each on top of the last.
      // eslint-disable-next-line no-await-in-loop
      await this.running;
    }
    if (!this.unsaved) return;
    // A page starts with its first letter.
    if (!this.snapshot.ref && isEmptyDoc(this.snapshot.doc)) return;
    this.running = this.saveOnce();
    await this.running;
    this.running = undefined;
    if (this.closed) return;
    if (this.unsaved && this.snapshot.status === 'saved') this.write(this.snapshot.doc);
  }

  private async saveOnce(): Promise<void> {
    const { doc } = this.snapshot;
    this.waitingSince = undefined;
    this.set({ status: 'saving' });
    try {
      const { ref } = this.snapshot;
      if (ref && !this.theirs) {
        const version = await this.store.change(ref, doc);
        this.own.add(version);
        this.base = version;
        this.set({ status: 'saved', savedAt: Date.now() });
      } else {
        const created = await this.store.create(doc);
        this.own.add(created.version);
        this.base = created.version;
        const copied = !!this.theirs;
        this.theirs = undefined;
        this.set({
          status: 'saved',
          savedAt: Date.now(),
          ref: created.ref,
          copied: copied || this.snapshot.copied,
        });
      }
      this.saved = doc;
    } catch (error) {
      if (error instanceof NoteTooLongError) this.set({ status: 'too_long' });
      else if (error instanceof NotesFullError) this.set({ status: 'full' });
      else {
        this.set({ status: 'failed' });
        if (!this.closed) this.saveIn(RETRY_MS);
      }
    }
  }

  /** The page was deleted: nothing may bring it back. */
  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }
}

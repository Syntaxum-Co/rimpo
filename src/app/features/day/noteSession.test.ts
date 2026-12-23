import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDoc } from './noteDoc';
import { NoteTooLongError } from './noteErrors';
import { NoteSession } from './noteSession';

const doc = (text: string, title = 'T'): NoteDoc => ({
  title,
  blocks: [{ type: 'paragraph', children: [{ text }] }],
});
const ref = { room_id: '!n', event_id: '$page' };

const setup = (page = true) => {
  let count = 0;
  const store = {
    create: vi.fn(async () => {
      count += 1;
      const id = `$new${count}`;
      return { ref: { room_id: '!n', event_id: id }, version: id };
    }),
    change: vi.fn(async () => {
      count += 1;
      return `$edit${count}`;
    }),
  };
  const session = new NoteSession(
    store,
    page ? { ref, version: '$page', doc: doc('one') } : undefined
  );
  return { store, session };
};

describe('NoteSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves once after a pause', async () => {
    const { store, session } = setup();
    session.write(doc('two'));
    await vi.advanceTimersByTimeAsync(1000);
    session.write(doc('three'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(store.change).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(store.change.mock.calls).toEqual([[ref, doc('three')]]);
    expect(session.get().status).toBe('saved');
    expect(session.unsaved).toBe(false);
  });

  it('saves while someone types without a pause', async () => {
    const { store, session } = setup();
    for (let i = 0; i < 25; i += 1) {
      session.write(doc(`text ${i}`));
      // eslint-disable-next-line no-await-in-loop
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(store.change).toHaveBeenCalledTimes(1);
  });

  it('creates a page only when something is written', async () => {
    const { store, session } = setup(false);
    session.write(doc('', ''));
    await session.save();
    expect(store.create).not.toHaveBeenCalled();
    session.write(doc('hello'));
    await session.save();
    expect(session.get().ref?.event_id).toBe('$new1');
    session.write(doc('hello there'));
    await session.save();
    expect(store.create).toHaveBeenCalledTimes(1);
    expect(store.change).toHaveBeenCalledTimes(1);
  });

  it('takes what another device wrote when nothing is unsaved', () => {
    const { session } = setup();
    session.arrived('$theirs', doc('theirs'));
    expect(session.get()).toMatchObject({ doc: doc('theirs'), revision: 1, copied: false });
  });

  it('loses neither text when both devices wrote', async () => {
    const { store, session } = setup();
    session.write(doc('mine'));
    session.arrived('$theirs', doc('theirs'));
    expect(session.get().doc).toEqual(doc('mine'));
    await session.save();
    expect(store.change).not.toHaveBeenCalled();
    expect(store.create).toHaveBeenCalledWith(doc('mine'));
    expect(session.get()).toMatchObject({ copied: true, ref: { event_id: '$new1' } });
  });

  it('does not take its own saves for those of another device', async () => {
    const { store, session } = setup();
    session.write(doc('two'));
    await session.save();
    session.write(doc('three'));
    session.arrived('$edit1', doc('two'));
    await session.save();
    expect(store.create).not.toHaveBeenCalled();
    expect(store.change).toHaveBeenCalledTimes(2);
  });

  it('saves again what was written during a save', async () => {
    const { store, session } = setup();
    session.write(doc('two'));
    const saving = session.save();
    session.write(doc('three'));
    await saving;
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.change).toHaveBeenLastCalledWith(ref, doc('three'));
    expect(session.unsaved).toBe(false);
  });

  it('keeps the text after a failure and tries again', async () => {
    const { store, session } = setup();
    store.change.mockRejectedValueOnce(new Error('offline'));
    session.write(doc('two'));
    await session.save();
    expect(session.get().status).toBe('failed');
    expect(session.unsaved).toBe(true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(session.get().status).toBe('saved');
  });

  it('says when a page is too long, without trying again by itself', async () => {
    const { store, session } = setup();
    store.change.mockRejectedValue(new NoteTooLongError());
    session.write(doc('two'));
    await session.save();
    expect(session.get().status).toBe('too_long');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.change).toHaveBeenCalledTimes(1);
  });

  it('never saves a deleted page', async () => {
    const { store, session } = setup();
    session.write(doc('two'));
    session.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.change).not.toHaveBeenCalled();
  });
});

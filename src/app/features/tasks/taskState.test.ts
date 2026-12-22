import { describe, expect, it } from 'vitest';
import type { TaskChange } from './taskContent';
import { settleTask, TaskChangeRecord } from './taskState';

const ALICE = '@alice:example.org';
const BOB = '@bob:example.org';
const CAROL = '@carol:example.org';
const MALLORY = '@mallory:example.org';
const task = { title: 'Send the plan', owner: BOB, due: '2026-12-24' };

const at = (ts: number, sender: string, change: TaskChange, id = `$${ts}`): TaskChangeRecord => ({
  id,
  sender,
  ts,
  change,
});
const settle = (...changes: TaskChangeRecord[]) => settleTask(task, ALICE, changes);

describe('settleTask', () => {
  it('starts as it was made', () => {
    expect(settle()).toMatchObject({ ...task, done: false });
  });

  it('lets the owner finish what someone else made, and either open it again', () => {
    expect(settle(at(1, BOB, { done: true })).done).toBe(true);
    expect(settle(at(1, BOB, { done: true }), at(2, ALICE, { done: false })).done).toBe(false);
  });

  it('ignores everyone else, also when they give it to themselves', () => {
    const state = settle(
      at(1, MALLORY, { owner: MALLORY }),
      at(2, MALLORY, { done: true }),
      at(3, MALLORY, { due: null })
    );
    expect(state).toMatchObject({ ...task, done: false });
    expect(state.editors.has(MALLORY)).toBe(false);
  });

  it('lets a new owner change it, and hand it on', () => {
    const state = settle(
      at(1, BOB, { owner: CAROL }),
      at(2, CAROL, { due: null }),
      at(3, CAROL, { owner: ALICE })
    );
    expect(state.owner).toBe(ALICE);
    expect(state.due).toBeUndefined();
    expect([...state.editors].sort()).toEqual([ALICE, BOB, CAROL]);
  });

  it('keeps changes of different things that were made at once', () => {
    expect(
      settle(at(1, ALICE, { due: '2026-12-31' }, '$a'), at(1, BOB, { done: true }, '$b'))
    ).toMatchObject({ due: '2026-12-31', done: true });
  });

  it('comes out the same in whatever order the changes arrive', () => {
    const changes = [
      at(5, ALICE, { owner: CAROL }, '$x'),
      at(5, BOB, { owner: BOB }, '$y'),
      at(6, CAROL, { done: true }),
      at(7, BOB, { done: false }),
      at(8, MALLORY, { done: true }),
    ];
    const expected = settle(...changes);
    expect(expected).toMatchObject({ owner: BOB, done: false });
    changes.forEach((_, index) => {
      const turned = [...changes.slice(index), ...changes.slice(0, index)];
      expect(settle(...turned)).toEqual(expected);
      expect(settle(...turned.reverse())).toEqual(expected);
    });
  });
});

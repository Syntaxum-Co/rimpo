import { describe, expect, it } from 'vitest';
import type { Poll } from './pollContent';
import { pickOption, PollRelation, sharePercent, tallyPoll, withMyVote } from './pollTally';

const RESPONSE = 'org.matrix.msc3381.poll.response';
const poll: Poll = {
  question: 'Lunch?',
  options: ['a', 'b', 'c'].map((id) => ({ id, text: id })),
  maxSelections: 2,
  hidden: false,
  stable: false,
};

let next = 0;
const vote = (sender: string, ts: number, answers: unknown, more = {}): PollRelation => {
  next += 1;
  return {
    id: `$${next}`,
    type: RESPONSE,
    sender,
    ts,
    content: { [RESPONSE]: { answers } },
    ...more,
  };
};
const end = (sender: string, ts: number, type = 'org.matrix.msc3381.poll.end'): PollRelation => {
  next += 1;
  return { id: `$${next}`, type, sender, ts, content: {} };
};
const count = (relations: PollRelation[]) =>
  tallyPoll(poll, relations, 'me', (userId) => userId === 'owner');

describe('tallyPoll', () => {
  it('counts the latest vote of each person, whatever order they come in', () => {
    const tally = count([
      vote('x', 30, ['b']),
      vote('x', 10, ['a']),
      vote('me', 20, ['b', 'c']),
      { ...vote('y', 5, []), type: 'm.poll.response', content: { 'm.selections': ['c'] } },
    ]);
    expect(Object.fromEntries(tally.voters)).toEqual({ a: [], b: ['me', 'x'], c: ['y', 'me'] });
    expect(tally).toMatchObject({ total: 3, mine: ['b', 'c'], ended: false, winners: ['b', 'c'] });
  });

  it('drops the vote of someone whose latest one is empty or invalid', () => {
    const tally = count([
      vote('x', 1, ['a']),
      vote('x', 2, []),
      vote('y', 1, ['a']),
      vote('y', 2, ['nope']),
    ]);
    expect(tally).toMatchObject({ total: 0, winners: [] });
  });

  it('closes at the first end event of someone allowed, and ignores later votes', () => {
    const tally = count([
      end('stranger', 1),
      vote('x', 10, ['a']),
      vote('y', 20, ['b']),
      end('owner', 20),
      vote('x', 21, ['b']),
      end('stranger', 30),
      end('owner', 40, 'm.poll.end'),
    ]);
    expect(tally.ended).toBe(true);
    expect(Object.fromEntries(tally.voters)).toEqual({ a: ['x'], b: ['y'], c: [] });
    expect(tally.winners).toEqual(['a', 'b']);
  });

  it('stays open when only others tried to end it', () => {
    expect(count([end('stranger', 1), vote('x', 2, ['a'])])).toMatchObject({
      ended: false,
      total: 1,
    });
  });

  it('puts a vote the server just took last, even if this clock runs behind', () => {
    expect(count([vote('me', 100, ['a']), vote('me', 1, ['b'], { fresh: true })]).mine).toEqual([
      'b',
    ]);
  });
});

describe('my vote', () => {
  it('shows before the server has it', () => {
    const tally = count([vote('x', 1, ['a']), vote('me', 2, ['a'])]);
    const changed = withMyVote(tally, 'me', ['b']);
    expect(changed).toMatchObject({ total: 2, mine: ['b'] });
    expect(changed.voters.get('a')).toEqual(['x']);
    expect(withMyVote(tally, 'me', []).total).toBe(1);
  });

  it('replaces a single choice, and toggles several up to the limit', () => {
    expect(pickOption({ ...poll, maxSelections: 1 }, ['a'], 'b')).toEqual(['b']);
    expect(pickOption(poll, ['a'], 'b')).toEqual(['a', 'b']);
    expect(pickOption(poll, ['a', 'b'], 'a')).toEqual(['b']);
    expect(pickOption(poll, ['a', 'b'], 'c')).toEqual(['a', 'b']);
  });
});

it('has a share without votes', () => {
  expect(sharePercent(0, 0)).toBe(0);
  expect(sharePercent(2, 3)).toBe(67);
});

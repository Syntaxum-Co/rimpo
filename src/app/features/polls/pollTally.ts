import { Poll, POLL_END_TYPES, POLL_RESPONSE_TYPES, readVote } from './pollContent';

/** The parts of a response or end event a tally reads. */
export type PollRelation = {
  id: string;
  type: string;
  sender: string;
  ts: number;
  content: Record<string, unknown>;
  /** The server accepted it but it hasn't come back yet: newer than all, whatever our clock says. */
  fresh?: boolean;
};

export type PollTally = {
  /** Who picked each option, oldest vote first. */
  voters: Map<string, string[]>;
  /** People with a valid vote. In a multiple choice poll this is less than the sum of votes. */
  total: number;
  mine: string[];
  ended: boolean;
  /** The options with the most votes; none without votes, several in a tie. */
  winners: string[];
};

const byTime = (a: PollRelation, b: PollRelation): number =>
  Number(!!a.fresh) - Number(!!b.fresh) || a.ts - b.ts || (a.id < b.id ? -1 : 1);

/**
 * Counts a poll. Each person's latest vote counts, even when it is invalid (then they have none).
 * The first end event from someone allowed to end the poll closes it, and later votes are void.
 */
export const tallyPoll = (
  poll: Poll,
  relations: PollRelation[],
  me: string,
  mayEnd: (userId: string) => boolean
): PollTally => {
  const sorted = [...relations].sort(byTime);
  const end = sorted.find(({ type, sender }) => POLL_END_TYPES.includes(type) && mayEnd(sender));

  const latest = new Map<string, string[]>();
  sorted.forEach(({ type, sender, ts, content }) => {
    if (!POLL_RESPONSE_TYPES.includes(type) || (end && ts > end.ts)) return;
    latest.delete(sender);
    latest.set(sender, readVote(content, poll));
  });

  const voters = new Map<string, string[]>(poll.options.map(({ id }) => [id, []]));
  let total = 0;
  latest.forEach((ids, sender) => {
    if (ids.length > 0) total += 1;
    ids.forEach((id) => voters.get(id)?.push(sender));
  });
  const most = Math.max(...Array.from(voters.values(), (list) => list.length));
  return {
    voters,
    total,
    mine: latest.get(me) ?? [],
    ended: !!end,
    winners:
      most > 0 ? poll.options.flatMap(({ id }) => (voters.get(id)?.length === most ? id : [])) : [],
  };
};

/** The tally with a vote of mine that is still on its way. */
export const withMyVote = (tally: PollTally, me: string, picked: string[]): PollTally => {
  const voters = new Map<string, string[]>();
  tally.voters.forEach((list, id) => {
    const others = list.filter((userId) => userId !== me);
    voters.set(id, picked.includes(id) ? [...others, me] : others);
  });
  return {
    ...tally,
    voters,
    mine: picked,
    total: tally.total - Number(tally.mine.length > 0) + Number(picked.length > 0),
  };
};

/** The selection after a tap: one choice replaces, several toggle up to the poll's limit. */
export const pickOption = (poll: Poll, picked: string[], id: string): string[] => {
  if (poll.maxSelections === 1) return [id];
  if (picked.includes(id)) return picked.filter((other) => other !== id);
  return picked.length < poll.maxSelections ? [...picked, id] : picked;
};

export const sharePercent = (votes: number, total: number): number =>
  total > 0 ? Math.round((votes / total) * 100) : 0;

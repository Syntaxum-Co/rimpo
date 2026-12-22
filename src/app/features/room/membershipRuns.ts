/**
 * Consecutive membership events ("Bob joined", "Carol was invited"…) shown as one line, which
 * opens to the events themselves. The "Hide membership change" setting still hides them all.
 */

export type TimelineRow = {
  /** The row is a membership change (not a name or picture change). */
  member: boolean;
  /** The event renders something; the ones that do not neither join nor break a run. */
  shown: boolean;
  /** A day or "new messages" divider comes right before the row. */
  divider: boolean;
};

const MIN_RUN = 2;

/** The runs of membership rows worth one line, as the indexes of their rows. */
export const findMembershipRuns = (rows: TimelineRow[]): number[][] => {
  const runs: number[][] = [];
  let run: number[] = [];
  const close = () => {
    if (run.length >= MIN_RUN) runs.push(run);
    run = [];
  };
  rows.forEach((row, index) => {
    if (!row.shown) return;
    if (!row.member || row.divider) close();
    if (row.member) run.push(index);
  });
  close();
  return runs;
};

export type MembershipChange = {
  userId: string;
  senderId: string;
  before?: string;
  after?: string;
};

export type MembershipOutcome =
  | 'joined'
  | 'visited'
  | 'returned'
  | 'invited'
  | 'asked'
  | 'left'
  | 'declined'
  | 'uninvited'
  | 'removed'
  | 'banned'
  | 'unbanned';

const outcomeOf = (changes: MembershipChange[]): MembershipOutcome => {
  const { userId, senderId, before, after } = changes[changes.length - 1];
  const self = userId === senderId;
  if (after === 'join') return changes[0].before === 'join' ? 'returned' : 'joined';
  if (after === 'invite') return 'invited';
  if (after === 'knock') return 'asked';
  if (after === 'ban') return 'banned';
  if (before === 'ban') return 'unbanned';
  if (before === 'invite' || before === 'knock') return self ? 'declined' : 'uninvited';
  if (!self) return 'removed';
  return changes.some((change) => change.after === 'join') ? 'visited' : 'left';
};

/** What a run amounts to: each person once, under where they ended up, in order of appearance. */
export const summarizeMembership = (
  changes: MembershipChange[]
): Array<{ outcome: MembershipOutcome; userIds: string[] }> => {
  const byUser = new Map<string, MembershipChange[]>();
  changes.forEach((change) => {
    byUser.set(change.userId, [...(byUser.get(change.userId) ?? []), change]);
  });
  const byOutcome = new Map<MembershipOutcome, string[]>();
  byUser.forEach((userChanges, userId) => {
    const outcome = outcomeOf(userChanges);
    byOutcome.set(outcome, [...(byOutcome.get(outcome) ?? []), userId]);
  });
  return Array.from(byOutcome, ([outcome, userIds]) => ({ outcome, userIds }));
};

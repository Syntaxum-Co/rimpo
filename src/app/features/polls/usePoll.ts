import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useEventStatus } from '../../hooks/useEventStatus';
import { buildPollEnd, buildVote, Poll, POLL_END_TYPES, POLL_RESPONSE_TYPES } from './pollContent';
import { getPollVotes } from './pollStore';
import { pickOption, tallyPoll, withMyVote } from './pollTally';

/** Whether this person may end a poll: its creator, or who may remove others' messages. */
export const mayEndPoll = (room: Room, start: MatrixEvent, userId: string): boolean =>
  userId === start.getSender() || room.currentState.maySendRedactionForEvent(start, userId);

/** Whether I may send an event of this type. In an encrypted room the server sees no type. */
export const maySendPollEvent = (room: Room, type: string): boolean =>
  room.getMyMembership() === 'join' &&
  room.currentState.maySendEvent(
    room.hasEncryptionStateEvent() ? 'm.room.encrypted' : type,
    room.myUserId
  );

/** A poll's votes, kept current, and what I can do with it. */
export const usePoll = (room: Room, start: MatrixEvent, poll: Poll) => {
  const mx = useMatrixClient();
  const me = mx.getSafeUserId();
  // A poll I just sent gets its ID from the server after it is drawn.
  const sent = useEventStatus(start) === null;
  const pollId = start.getId() ?? '';
  const votes = getPollVotes(mx, room, pollId);
  const state = useSyncExternalStore(votes.subscribe, votes.getState);

  const counted = useMemo(
    () => tallyPoll(poll, state.relations, me, (userId) => mayEndPoll(room, start, userId)),
    [poll, state.relations, me, room, start]
  );
  const tally = useMemo(
    () => (state.sending && !counted.ended ? withMyVote(counted, me, state.sending) : counted),
    [counted, state.sending, me]
  );

  const open = sent && state.status === 'ready' && !tally.ended;
  const pick = useCallback(
    (optionId: string) => {
      const picked = pickOption(poll, tally.mine, optionId);
      if (picked === tally.mine || (poll.maxSelections === 1 && tally.mine[0] === optionId)) return;
      votes.vote(picked, (ids) => buildVote(poll, pollId, ids));
    },
    [votes, poll, pollId, tally.mine]
  );
  const end = useCallback(
    (text: string) => {
      const { type, content } = buildPollEnd(poll, pollId, text);
      return votes.send(type, content);
    },
    [votes, poll, pollId]
  );

  return {
    status: state.status,
    tally,
    incomplete: state.incomplete,
    voteFailed: state.sendFailed,
    /** Never before the end when the poll hides them. */
    showResults: state.status === 'ready' && (tally.ended || !poll.hidden),
    canVote: open && maySendPollEvent(room, POLL_RESPONSE_TYPES[0]),
    canEnd: open && mayEndPoll(room, start, me) && maySendPollEvent(room, POLL_END_TYPES[0]),
    pick,
    end,
    reload: votes.load,
  };
};

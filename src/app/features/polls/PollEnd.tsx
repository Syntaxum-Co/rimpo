import React, { ReactElement, ReactNode } from 'react';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useRoomEvent } from '../../hooks/useRoomEvent';
import { getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart } from '../../utils/matrix';
import { fillSlots, slot } from '../../utils/fillSlots';
import { getPollReference, isPollStartType, readPoll } from './pollContent';
import { mayEndPoll } from './usePoll';

type PollEndProps = {
  room: Room;
  mEvent: MatrixEvent;
  children: (line: ReactNode, pollId: string) => ReactElement;
};

/**
 * What an end event says in the conversation: who ended which poll. Nothing for one that ends
 * nothing: its sender may not end the poll, or the poll is gone.
 */
export function PollEnd({ room, mEvent, children }: PollEndProps) {
  const { t } = useTranslation();
  const pollId = getPollReference(mEvent) ?? '';
  const start = useRoomEvent(room, pollId);
  const sender = mEvent.getSender() ?? '';
  if (!start || start.isRedacted() || !isPollStartType(start.getType())) return null;
  const poll = readPoll(start.getContent());
  if (!poll || !mayEndPoll(room, start, sender)) return null;
  const name = getMemberDisplayName(room, sender) ?? getMxIdLocalPart(sender) ?? sender;
  return children(
    fillSlots(t('Polls.ended_by', { name: slot('name'), question: slot('question') }), {
      name: <b>{name}</b>,
      question: poll.question,
    }),
    pollId
  );
}

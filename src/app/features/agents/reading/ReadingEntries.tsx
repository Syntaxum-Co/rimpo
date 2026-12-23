import React from 'react';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useAtomValue, useSetAtom } from 'jotai';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import type { RoomAgent } from '../agentEvents';
import { useCallableRoomAgents } from '../RoomAgentControl';
import { useRoomAgentDirectory } from '../RoomAgentDirectory';
import { missedInRoom } from './missed';
import { readingAnswersAtom, readingAtom, readingKey } from './readingAtoms';
import { holdsTranscript, transcriptFromMessage } from './transcript';
import * as css from './Reading.css';

/** Below this, reading them is faster than asking. */
const WORTH_A_SUMMARY = 5;

/** The room's agents that read for one person. */
export const useReadingAgents = (room: Room): RoomAgent[] =>
  useCallableRoomAgents(room, useRoomAgentDirectory()).filter(({ reads }) => reads);

/** Under "New messages": a summary of them, where there are many and an agent to ask. */
export function MissedOffer({ room, since }: { room: Room; since: string }) {
  const { t } = useTranslation();
  const open = useSetAtom(readingAtom);
  const answers = useAtomValue(readingAnswersAtom);
  const agents = useReadingAgents(room);
  if (agents.length === 0 || missedInRoom(room, since) < WORTH_A_SUMMARY) return null;
  const target = { kind: 'missed', room, agents, since } as const;
  const answered = answers[readingKey(target)] !== undefined;
  return (
    <div className={css.Offer}>
      <button type="button" className={css.OfferButton} onClick={() => open(target)}>
        <Icon size="100" src={Icons.Bot} />
        {answered ? t('Reading.show_summary') : t('Reading.missed')}
      </button>
    </div>
  );
}

/** Finds tasks in a message that can hold a transcript; undefined for any other. */
export const useFindTasks = (
  room: Room,
  mEvent: MatrixEvent | undefined,
  text: string | undefined
): (() => void) | undefined => {
  const mx = useMatrixClient();
  const open = useSetAtom(readingAtom);
  const useAuthentication = useMediaAuthentication();
  const agents = useReadingAgents(room);
  if (!mEvent || agents.length === 0 || !room.maySendMessage()) return undefined;
  if (mEvent.isRedacted() || mEvent.isDecryptionFailure()) return undefined;
  if (!holdsTranscript(mEvent.getContent(), text)) return undefined;
  return () =>
    open({
      kind: 'transcript',
      room,
      agents,
      transcript: transcriptFromMessage(mx, room, mEvent, text, useAuthentication),
    });
};

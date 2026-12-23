import { useCallback, useEffect, useRef, useState } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../../hooks/useAlive';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import type { CalendarDate } from '../../tasks/taskContent';
import type { RoomAgent } from '../agentEvents';
import {
  MissedPreview,
  Proposals,
  ReadingApi,
  ReadingError,
  readingError,
  Summary,
  TranscriptPreview,
} from './readingApi';
import {
  Draft,
  ReadingAnswer,
  readingAnswersAtom,
  readingKey,
  ReadingTarget,
} from './readingAtoms';
import { TranscriptProblem } from './transcript';

export type ReadingPreview =
  | ({ kind: 'missed' } & MissedPreview)
  | ({ kind: 'transcript' } & TranscriptPreview);

const draftsOf = ({ tasks }: Proposals): Draft[] =>
  tasks.map(({ title, owner, owner_said: ownerSaid, due, passages }) => ({
    title,
    owner: owner ?? undefined,
    ownerSaid: ownerSaid ?? undefined,
    due: due ?? undefined,
    passages: passages.map(({ text }) => text),
    // A task needs an owner, and picking one is not for a machine to guess.
    chosen: owner !== null,
  }));

const summaryAnswer = (summary: Summary): ReadingAnswer => ({
  kind: 'missed',
  summary,
  provider: summary.provider,
  model: summary.model,
  unsourced: summary.unsourced,
});

/** One reading: what would be sent, sending it when the person says so, and the answer. */
export const useReading = (target: ReadingTarget) => {
  const { i18n } = useTranslation();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const alive = useAlive();
  const { room, agents } = target;
  const key = readingKey(target);
  const [answers, setAnswers] = useAtom(readingAnswersAtom);
  const answer = answers[key];

  const [agent, setAgent] = useState<RoomAgent>(agents[0]);
  const [day, setDay] = useState<CalendarDate | undefined>(
    target.kind === 'transcript' ? target.transcript.day : undefined
  );
  const [preview, setPreview] = useState<ReadingPreview>();
  const [error, setError] = useState<ReadingError>();
  const text = useRef<Promise<string>>();
  const checking = useRef<AbortController>();

  /** Asks what would be sent. Nothing goes to the provider. */
  const check = useCallback(async () => {
    checking.current?.abort();
    const request = new AbortController();
    checking.current = request;
    setPreview(undefined);
    try {
      if (!agentManager) throw new Error('No Gateway');
      const api = new ReadingApi(mx, agentManager, room.roomId);
      let next: ReadingPreview;
      if (target.kind === 'missed') {
        const { since } = target;
        const missed = await api.previewMissed(agent.matrixUserId, since, request.signal);
        next = { kind: 'missed', ...missed };
      } else {
        text.current ??= target.transcript.load();
        const transcript = await api.previewTranscript(
          agent.matrixUserId,
          await text.current,
          day ?? target.transcript.day,
          request.signal
        );
        next = { kind: 'transcript', ...transcript };
      }
      if (!request.signal.aborted) setPreview(next);
    } catch (failure) {
      if (request.signal.aborted) return;
      text.current = undefined;
      setError(failure instanceof TranscriptProblem ? failure.code : readingError(failure));
    }
  }, [agentManager, mx, room, target, agent, day]);

  const answered = answer !== undefined;
  useEffect(() => {
    if (!answered) check();
    return () => checking.current?.abort();
  }, [answered, check]);

  /** The person said yes to the preview on screen. It is good for one time. */
  const send = async () => {
    if (!preview?.id || !agentManager || answered) return;
    const api = new ReadingApi(mx, agentManager, room.roomId);
    const { id } = preview;
    const settle = (value: ReadingAnswer | undefined) =>
      setAnswers((all) => ({ ...all, [key]: value }));
    setError(undefined);
    settle({ kind: 'sending' });
    try {
      if (preview.kind === 'missed') {
        settle(summaryAnswer(await api.sendMissed(id, i18n.language)));
      } else {
        const made = await api.sendTranscript(id, i18n.language, (await text.current) ?? '');
        settle({
          kind: 'transcript',
          drafts: draftsOf(made),
          provider: made.provider,
          model: made.model,
          unsourced: made.unsourced,
        });
      }
    } catch (failure) {
      // Back to the question, with a new count: the old one is used up.
      settle(undefined);
      if (alive()) setError(readingError(failure));
    }
  };

  return {
    answer,
    agent,
    day,
    preview,
    error,
    send,
    selectAgent: (next: RoomAgent) => {
      setError(undefined);
      setAgent(next);
    },
    selectDay: (next: CalendarDate) => {
      setError(undefined);
      setDay(next);
    },
    retry: () => {
      setError(undefined);
      check();
    },
    again: () => setAnswers((all) => ({ ...all, [key]: undefined })),
  };
};

export type Reading = ReturnType<typeof useReading>;

/** Changes the drafts of a transcript, kept while the app is open. */
export const useChangeDrafts = (target: ReadingTarget) => {
  const setAnswers = useSetAtom(readingAnswersAtom);
  const key = readingKey(target);
  return useCallback(
    (change: (drafts: Draft[]) => Draft[]) =>
      setAnswers((all) => {
        const answer = all[key];
        if (answer?.kind !== 'transcript') return all;
        return { ...all, [key]: { ...answer, drafts: change(answer.drafts) } };
      }),
    [setAnswers, key]
  );
};

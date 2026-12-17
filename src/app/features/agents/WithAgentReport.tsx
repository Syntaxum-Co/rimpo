import { ReactNode, useEffect, useReducer } from 'react';
import { EventTimelineSet, MatrixEvent, MatrixEventEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { findAgentReportForAnswer, RoomAgent } from './agentEvents';
import { PROVIDER_NAMES } from './providers';

type WithAgentReportProps = {
  answer: MatrixEvent;
  timelineSet: EventTimelineSet;
  agents: RoomAgent[];
  children: (agentLabel: string | undefined) => ReactNode;
};

// The SDK files a decrypted relation after a few promise turns, not when `Decrypted` fires.
const AFTER_RELATIONS_MS = 50;

/**
 * Renders a message of an encrypted room again when what hangs off it is decrypted: its
 * report (the "Provider · model" label passed to `children`) and its edits (an agent's new
 * buttons). Both arrive encrypted and are filed only once decrypted, after the row rendered.
 */
export function WithAgentReport({ answer, timelineSet, agents, children }: WithAgentReportProps) {
  const mx = useMatrixClient();
  const [, recheck] = useReducer((count: number) => count + 1, 0);
  const answerId = answer.getId();

  useEffect(() => {
    const timers = new Set<number>();
    const later = () => {
      recheck();
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        recheck();
      }, AFTER_RELATIONS_MS);
      timers.add(timer);
    };
    const onDecrypted = (event: MatrixEvent) => {
      if (event.getId() === answerId || event.getRelation()?.event_id === answerId) later();
    };
    mx.on(MatrixEventEvent.Decrypted, onDecrypted);
    answer.on(MatrixEventEvent.Replaced, recheck);
    return () => {
      mx.removeListener(MatrixEventEvent.Decrypted, onDecrypted);
      answer.removeListener(MatrixEventEvent.Replaced, recheck);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [mx, answer, answerId]);

  const report = findAgentReportForAnswer(answer, timelineSet, agents);
  return children(report && `${PROVIDER_NAMES[report.provider]} · ${report.model}`);
}

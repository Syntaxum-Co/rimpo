import { useEffect, useState } from 'react';
import { EventStatus, MatrixEvent, MatrixEventEvent } from 'matrix-js-sdk';

/** Statuses of a local echo the server has not accepted yet. */
const PENDING = new Set<EventStatus | null>([
  EventStatus.ENCRYPTING,
  EventStatus.QUEUED,
  EventStatus.SENDING,
]);

export const isPendingStatus = (status: EventStatus | null): boolean => PENDING.has(status);

/**
 * The send status of an event, kept current: `null` for an event from the server, otherwise
 * the status of the local echo (encrypting, queued, sending, sent or not sent). The SDK
 * updates the same event object when the server answers and when its echo comes back.
 */
export function useEventStatus(mEvent: MatrixEvent): EventStatus | null {
  const [status, setStatus] = useState<EventStatus | null>(mEvent.status);

  useEffect(() => {
    setStatus(mEvent.status);
    const onStatus = (_event: MatrixEvent, next: EventStatus | null) => setStatus(next);
    mEvent.on(MatrixEventEvent.Status, onStatus);
    return () => {
      mEvent.removeListener(MatrixEventEvent.Status, onStatus);
    };
  }, [mEvent]);

  return status;
}

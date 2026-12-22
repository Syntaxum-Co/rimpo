import { MatrixEvent } from 'matrix-js-sdk';

/** Long enough to survive a slow first render, short enough not to replay while scrolling. */
const FRESH_MS = 1500;

/**
 * Whether an event has only just happened, so it may move as it appears. History, and rows that
 * scroll back into view, stay still.
 */
export const isFreshEvent = (mEvent: MatrixEvent, now = Date.now()): boolean =>
  now - mEvent.localTimestamp < FRESH_MS;

/** A message this device is sending right now. */
export const isJustSent = (mEvent: MatrixEvent): boolean =>
  mEvent.status !== null && isFreshEvent(mEvent);

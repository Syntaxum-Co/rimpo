import { ClientEvent, MatrixClient, MatrixEvent } from 'matrix-js-sdk';

/** Follows one kind of account data, starting with what is there now. */
export const watchAccountData = (
  mx: MatrixClient,
  eventType: string,
  onEvent: (event: MatrixEvent | undefined) => void
): (() => void) => {
  const listener = (event: MatrixEvent) => {
    if (event.getType() === eventType) onEvent(event);
  };
  mx.on(ClientEvent.AccountData, listener);
  // It may have changed since the view that asks was drawn.
  onEvent(mx.getAccountData(eventType as any));
  return () => {
    mx.removeListener(ClientEvent.AccountData, listener);
  };
};

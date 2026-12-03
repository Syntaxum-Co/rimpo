import { MatrixClient, ReceiptType, Thread } from 'matrix-js-sdk';

export async function markAsRead(mx: MatrixClient, roomId: string, privateReceipt: boolean) {
  const room = mx.getRoom(roomId);
  if (!room) return;

  const timeline = room.getLiveTimeline().getEvents();
  const readEventId = room.getEventReadUpTo(mx.getUserId()!);

  const getLatestValidEvent = () => {
    for (let i = timeline.length - 1; i >= 0; i -= 1) {
      const latestEvent = timeline[i];
      if (latestEvent.getId() === readEventId) return null;
      if (!latestEvent.isSending()) return latestEvent;
    }
    return null;
  };
  if (timeline.length === 0) return;
  const latestEvent = getLatestValidEvent();
  if (latestEvent === null) return;

  await mx.sendReadReceipt(
    latestEvent,
    privateReceipt ? ReceiptType.ReadPrivate : ReceiptType.Read
  );
}

/** Sends a read receipt for the latest event of a thread. The SDK scopes it to the thread. */
export async function markThreadAsRead(mx: MatrixClient, thread: Thread, privateReceipt: boolean) {
  const events = thread.liveTimeline.getEvents();
  const latestEvent = [...events].reverse().find((evt) => !evt.isSending());
  const userId = mx.getUserId();
  if (!latestEvent || !userId) return;
  const latestId = latestEvent.getId();
  if (!latestId || thread.hasUserReadEvent(userId, latestId)) return;

  await mx.sendReadReceipt(
    latestEvent,
    privateReceipt ? ReceiptType.ReadPrivate : ReceiptType.Read
  );
}

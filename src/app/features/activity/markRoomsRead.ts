import { Direction, MatrixClient, MatrixEvent, ReceiptType } from 'matrix-js-sdk';

/** The parts of the client marking rooms read uses (a fake stands in for it in tests). */
export type ReceiptClient = Pick<
  MatrixClient,
  'createMessagesRequest' | 'getRoom' | 'sendReadReceipt'
>;

/**
 * The room's newest event: the server's (thread replies the client never loaded included),
 * else the newest live event the client has.
 */
const newestEvent = async (mx: ReceiptClient, roomId: string): Promise<MatrixEvent | undefined> => {
  try {
    const { chunk } = await mx.createMessagesRequest(roomId, null, 1, Direction.Backward);
    const raw = chunk[0];
    if (raw) return new MatrixEvent({ ...raw, room_id: roomId });
  } catch {
    // Offline or refused: the client's own copy still covers what it has seen.
  }
  return mx.getRoom(roomId)?.getLastLiveEvent() ?? undefined;
};

/**
 * "Mark all as read" on the Activity tab: clears whole rooms, threads included, because the
 * tab's dot counts a room's mentions wherever they are (`Room.getUnreadNotificationCount`
 * adds every thread). One unthreaded receipt on the room's newest event does that, even for
 * threads the client never loaded, which threaded receipts cannot reach. Every room is tried;
 * it fails if any receipt failed.
 */
export const markRoomsRead = async (
  mx: ReceiptClient,
  roomIds: string[],
  privateReceipt: boolean
): Promise<void> => {
  const type = privateReceipt ? ReceiptType.ReadPrivate : ReceiptType.Read;
  const results = await Promise.allSettled(
    roomIds.map(async (roomId) => {
      const event = await newestEvent(mx, roomId);
      if (event) await mx.sendReadReceipt(event, type, true);
    })
  );
  if (results.some((result) => result.status === 'rejected')) {
    throw new Error('Some rooms could not be marked as read');
  }
};

import { MatrixClient, MatrixError, Room } from 'matrix-js-sdk';

/** Whether people may ask to join under this rule: `knock`, or `knock_restricted`. */
export const asksToJoin = (joinRule?: string): boolean =>
  joinRule === 'knock' || joinRule === 'knock_restricted';

/**
 * Joins a room, or asks to join when the server says an invite is needed and the room takes
 * requests. Joining is tried first: an invite, or a space you are in, may already let you in.
 * Resolves to the room, or to `asked`.
 */
export const joinOrAsk = async (
  mx: MatrixClient,
  roomIdOrAlias: string,
  options: { viaServers?: string[]; joinRule?: string }
): Promise<Room | 'asked'> => {
  const { viaServers, joinRule } = options;
  try {
    return await mx.joinRoom(roomIdOrAlias, { viaServers });
  } catch (error) {
    const forbidden = error instanceof MatrixError && error.errcode === 'M_FORBIDDEN';
    if (!forbidden || !asksToJoin(joinRule)) throw error;
    await mx.knockRoom(roomIdOrAlias, { viaServers });
    return 'asked';
  }
};

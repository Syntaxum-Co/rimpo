/** How far a row must travel for its release to reply. */
export const SWIPE_THRESHOLD_PX = 56;
/** Past the threshold the row only creeps on, so the finger feels it has done enough. */
const RESISTANCE = 0.15;
const MAX_OFFSET_PX = 76;
/** The same distance that turns a long-press into a movement (`useLongPress`). */
const SLOP_PX = 10;
/** Android's back gesture starts here, at either edge of the screen. */
const EDGE_PX = 32;

/** Whether a finger that went down here can swipe: the edges belong to the system. */
export const canStartSwipe = (x: number, screenWidth: number): boolean =>
  x >= EDGE_PX && x <= screenWidth - EDGE_PX;

/** What a finger that moved this far is doing. Only a clear move to the right is a swipe. */
export const readSwipe = (dx: number, dy: number): 'undecided' | 'swipe' | 'other' => {
  if (Math.hypot(dx, dy) < SLOP_PX) return 'undecided';
  return dx > Math.abs(dy) * 1.5 ? 'swipe' : 'other';
};

/** Where the row is while the finger is this far from where it went down. */
export const swipeOffset = (dx: number): number => {
  const travel = Math.max(0, dx - SLOP_PX);
  if (travel <= SWIPE_THRESHOLD_PX) return travel;
  return Math.min(MAX_OFFSET_PX, SWIPE_THRESHOLD_PX + (travel - SWIPE_THRESHOLD_PX) * RESISTANCE);
};

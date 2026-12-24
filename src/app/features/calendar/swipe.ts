import type { TouchEvent } from 'react';

/** How far a finger goes sideways to change the days, and how much more than up or down. */
const DISTANCE = 56;
const SLOPE = 2;

let start: { x: number; y: number } | undefined;

/** On to the next days, or back, with a finger. The arrows do the same. */
export const swipeSteps = (onStep: (step: 1 | -1) => void) => ({
  onTouchStart: ({ touches }: TouchEvent) => {
    start = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : undefined;
  },
  onTouchEnd: ({ changedTouches }: TouchEvent) => {
    if (!start) return;
    const x = changedTouches[0].clientX - start.x;
    const y = changedTouches[0].clientY - start.y;
    start = undefined;
    if (Math.abs(x) >= DISTANCE && Math.abs(x) > SLOPE * Math.abs(y)) onStep(x < 0 ? 1 : -1);
  },
});
export type SwipeHandlers = Partial<ReturnType<typeof swipeSteps>>;

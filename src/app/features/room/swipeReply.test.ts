import { describe, expect, it } from 'vitest';
import { canStartSwipe, readSwipe, SWIPE_THRESHOLD_PX, swipeOffset } from './swipeReply';

describe('swipe to reply', () => {
  it('leaves the screen edges to the system back gesture', () => {
    expect(canStartSwipe(10, 390)).toBe(false);
    expect(canStartSwipe(380, 390)).toBe(false);
    expect(canStartSwipe(60, 390)).toBe(true);
  });

  it('is a swipe only when it clearly goes right', () => {
    expect(readSwipe(6, 2)).toBe('undecided');
    expect(readSwipe(14, 3)).toBe('swipe');
    expect(readSwipe(12, 10)).toBe('other');
    expect(readSwipe(3, -20)).toBe('other');
    expect(readSwipe(-20, 0)).toBe('other');
  });

  it('follows the finger to the threshold, then resists', () => {
    expect(swipeOffset(5)).toBe(0);
    expect(swipeOffset(40)).toBe(30);
    expect(swipeOffset(66)).toBe(SWIPE_THRESHOLD_PX);
    expect(swipeOffset(106)).toBe(SWIPE_THRESHOLD_PX + 6);
    expect(swipeOffset(1000)).toBe(76);
  });
});

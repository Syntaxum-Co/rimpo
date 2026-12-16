import { describe, expect, it } from 'vitest';
import { callPeople, formatElapsed, showsVideo } from './call';

describe('formatElapsed', () => {
  it('shows minutes and seconds, then hours', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(245)).toBe('4:05');
    expect(formatElapsed(3729)).toBe('1:02:09');
  });
});

describe('callPeople', () => {
  it('lists each person once, in join order, skipping unknown members', () => {
    expect(callPeople([{ userId: '@b:x' }, { userId: '@a:x' }, { userId: '@b:x' }, {}])).toEqual([
      '@b:x',
      '@a:x',
    ]);
  });
});

describe('showsVideo', () => {
  it('keeps a voice call on faces', () => {
    expect(showsVideo(false, [{ callIntent: 'audio' }, { callIntent: 'audio' }])).toBe(false);
    expect(showsVideo(false, [])).toBe(false);
  });

  it('shows video once the own camera is on or someone joined for video', () => {
    expect(showsVideo(true, [{ callIntent: 'audio' }])).toBe(true);
    expect(showsVideo(false, [{ callIntent: 'audio' }, { callIntent: 'video' }])).toBe(true);
  });
});

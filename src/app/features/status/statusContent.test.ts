import { describe, expect, it } from 'vitest';
import {
  cleanStatus,
  isLeftOver,
  isLiveMembership,
  ownStatusContent,
  readOwnStatus,
  shownStatus,
  splitStatus,
  wantedStatus,
} from './statusContent';

const words = { call: 'In a call', event: 'In a meeting' };
const quiet = { inCall: false, inEvent: false, now: 1000 };
const own = { call: true, event: true };

describe('splitStatus', () => {
  it('takes the emoji a status starts with, whole', () => {
    expect(splitStatus('🌴 Vacation')).toEqual({ emoji: '🌴', words: 'Vacation' });
    expect(splitStatus('👩🏽‍💻 Coding')).toEqual({ emoji: '👩🏽‍💻', words: 'Coding' });
    expect(splitStatus('🇧🇷 Rio')).toEqual({ emoji: '🇧🇷', words: 'Rio' });
    expect(splitStatus('❤️')).toEqual({ emoji: '❤️', words: '' });
  });

  it('gives one to words alone', () => {
    expect(splitStatus('9 to 5')).toEqual({ emoji: '💬', words: '9 to 5' });
  });
});

describe('shownStatus', () => {
  it('shows a short line of what others send', () => {
    expect(cleanStatus(' a\n\n b ')).toBe('a b');
    expect(cleanStatus('😀'.repeat(500))).toBe('😀'.repeat(100));
    expect(shownStatus({ presence: 'online', status_msg: { evil: 1 } })).toBeUndefined();
    expect(shownStatus({ presence: 'online' })).toBeUndefined();
    expect(shownStatus(undefined)).toBeUndefined();
  });

  it('keeps a vacation of someone away, and not a call', () => {
    expect(shownStatus({ presence: 'offline', status_msg: '🌴 Vacation' })).toBe('🌴 Vacation');
    expect(shownStatus({ presence: 'offline', status_msg: '☎️ In a call' })).toBeUndefined();
    expect(shownStatus({ presence: 'unavailable', status_msg: '☎️ In a call' })).toBeTruthy();
  });
});

describe('wantedStatus', () => {
  it('says a call over all, and an event only when nothing was set', () => {
    const vacation = { ...own, text: '🌴 Vacation' };
    expect(wantedStatus(own, quiet, words)).toBeUndefined();
    expect(wantedStatus(own, { ...quiet, inEvent: true }, words)).toBe('📅 In a meeting');
    expect(wantedStatus(own, { ...quiet, inCall: true, inEvent: true }, words)).toBe(
      '☎️ In a call'
    );
    expect(wantedStatus(vacation, { ...quiet, inEvent: true }, words)).toBe('🌴 Vacation');
    expect(wantedStatus(vacation, { ...quiet, inCall: true }, words)).toBe('☎️ In a call');
  });

  it('respects what was turned off, and the end of a status', () => {
    const off = { call: false, event: false };
    expect(wantedStatus(off, { ...quiet, inCall: true, inEvent: true }, words)).toBeUndefined();
    expect(wantedStatus({ ...own, text: 'Lunch', until: 1001 }, quiet, words)).toBe('Lunch');
    expect(wantedStatus({ ...own, text: 'Lunch', until: 1000 }, quiet, words)).toBeUndefined();
  });
});

describe('readOwnStatus', () => {
  it('reads what it wrote, and starts with both automatic ones on', () => {
    const status = { text: '🎯 Focus', until: 5, call: false, event: true };
    expect(readOwnStatus(ownStatusContent(status))).toEqual(status);
    expect(readOwnStatus(undefined)).toEqual({ call: true, event: true });
    expect(readOwnStatus({ version: 2, text: 'x', call: false })).toEqual({
      call: true,
      event: true,
    });
  });
});

describe('isLeftOver', () => {
  it('takes away what rimpo set, not what another app did', () => {
    expect(isLeftOver('☎️ In a call', own)).toBe(true);
    expect(isLeftOver('Lunch', { ...own, text: 'Lunch', until: 1 })).toBe(true);
    expect(isLeftOver('Set in another app', own)).toBe(false);
    expect(isLeftOver(undefined, own)).toBe(false);
  });
});

describe('isLiveMembership', () => {
  it('counts one that was not left and has not expired', () => {
    const joined = { application: 'm.call', expires: 100 };
    expect(isLiveMembership(joined, 1000, 1099)).toBe(true);
    expect(isLiveMembership(joined, 1000, 1100)).toBe(false);
    expect(isLiveMembership({ ...joined, created_ts: 2000 }, 1000, 2050)).toBe(true);
    expect(isLiveMembership({}, 1000, 1001)).toBe(false);
  });
});

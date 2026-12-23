import { describe, expect, it } from 'vitest';
import {
  parseScheduled,
  readSupport,
  reconcileStopped,
  ScheduledMessage,
  StoppedMessage,
} from './scheduledList';

const versions = (flag?: unknown) => ({
  versions: ['v1.12'],
  unstable_features: flag === undefined ? {} : { 'org.matrix.msc4140': flag },
});
const limit = (ms: unknown) => ({ 'org.matrix.msc4140.delayed_events': { max_delay_ms: ms } });

describe('support', () => {
  it('is on, with the limit the server names', () => {
    expect(readSupport(versions(true), limit(1000 * 3600))).toEqual({
      state: 'on',
      maxDelay: 1000 * 3600,
    });
    expect(readSupport(versions(true))).toEqual({ state: 'on' });
    expect(readSupport(versions(true), limit('30d'))).toEqual({ state: 'on' });
  });

  it('is off when the server says so or knows nothing of it', () => {
    expect(readSupport(versions(false), limit(0))).toEqual({ state: 'off' });
    expect(readSupport(versions())).toEqual({ state: 'off' });
    expect(readSupport({ versions: ['v1.1'] })).toEqual({ state: 'off' });
  });

  it('tells a limit that is too short from being off', () => {
    expect(readSupport(versions(true), limit(30_000))).toEqual({
      state: 'too_short',
      maxDelay: 30_000,
    });
  });

  it('is unknown, not off, when the answer makes no sense', () => {
    expect(readSupport(undefined)).toEqual({ state: 'unknown' });
    expect(readSupport('<html>')).toEqual({ state: 'unknown' });
    expect(readSupport({ unstable_features: {} })).toEqual({ state: 'unknown' });
  });
});

const item = {
  delay_id: 'syd_b',
  room_id: '!r:x',
  type: 'm.room.message',
  delay_ms: 60_000,
  delayed_since_ts: 1_000,
  content: { msgtype: 'm.text', body: 'Later' },
};

describe('the server’s list', () => {
  it('reads both shapes, soonest first', () => {
    const { delay_ms: delay, delayed_since_ts: since, ...rest } = item;
    const older = { ...rest, delay_id: 'syd_a', delay: delay - 1, running_since: since };
    const expected = ['syd_a', 'syd_b'];
    expect(parseScheduled({ delayed_events: [item, older] }).map((m) => m.delayId)).toEqual(
      expected
    );
    expect(parseScheduled({ scheduled: [item, older] }).map((m) => m.delayId)).toEqual(expected);
    expect(parseScheduled({ delayed_events: [item] })[0]).toEqual({
      delayId: 'syd_b',
      roomId: '!r:x',
      sendAt: 61_000,
      content: item.content,
    });
  });

  it('leaves out calls and what is malformed', () => {
    const others = [
      null,
      { ...item, state_key: '' },
      { ...item, type: 'org.matrix.msc3401.call.member' },
      { ...item, content: {} },
      { ...item, delay_ms: '60000' },
    ];
    expect(parseScheduled({ delayed_events: others })).toEqual([]);
    expect(parseScheduled(null)).toEqual([]);
    expect(parseScheduled({ delayed_events: 'x' })).toEqual([]);
  });
});

describe('stopped texts', () => {
  const content = { msgtype: 'm.text', body: 'New text' };
  const text: StoppedMessage = {
    id: 'old',
    replaces: 'old',
    roomId: '!r:x',
    content,
    reason: 'change',
  };
  const waiting = (delayId: string, body: string): ScheduledMessage => ({
    delayId,
    roomId: '!r:x',
    sendAt: 1,
    content: { msgtype: 'm.text', body },
  });

  it('are dropped when the server holds the old message or the new one', () => {
    expect(reconcileStopped([text], [waiting('old', 'Old text')])).toEqual([]);
    expect(reconcileStopped([text], [waiting('new', 'New text')])).toEqual([]);
  });

  it('are kept when it holds neither', () => {
    expect(reconcileStopped([text], [waiting('other', 'Other')])).toEqual([
      { ...text, settled: 'absent' },
    ]);
  });

  it('wait while they are being replaced', () => {
    const stopped = [text];
    expect(reconcileStopped(stopped, [waiting('old', 'Old text')], new Set(['old']))).toBe(stopped);
  });
});

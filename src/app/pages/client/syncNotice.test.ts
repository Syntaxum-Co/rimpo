import { SyncState } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { noticeDelay, syncNotice } from './syncNotice';

describe('syncNotice', () => {
  it('is quiet while syncing, before starting and once stopped', () => {
    expect(syncNotice(SyncState.Syncing)).toBeUndefined();
    expect(syncNotice(SyncState.Stopped)).toBeUndefined();
    expect(syncNotice(null)).toBeUndefined();
  });

  it('says connecting from the cache and while catching up, after a delay', () => {
    expect(syncNotice(SyncState.Prepared)).toBe('connecting');
    expect(syncNotice(SyncState.Catchup)).toBe('connecting');
    expect(noticeDelay('connecting')).toBeGreaterThan(1000);
  });

  it('says at once that the connection is lost', () => {
    expect(syncNotice(SyncState.Reconnecting)).toBe('reconnecting');
    expect(syncNotice(SyncState.Error)).toBe('lost');
    expect(noticeDelay('reconnecting')).toBe(0);
    expect(noticeDelay('lost')).toBe(0);
  });
});

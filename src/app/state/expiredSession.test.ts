import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  expireSession,
  getExpiredDeviceId,
  getExpiredSession,
  startSession,
} from './expiredSession';
import { getFallbackSession, setFallbackSession } from './sessions';

const URL = 'https://matrix.example.org';
const ALICE = '@alice:example.org';

let storage: Map<string, string>;
let databases: string[];

beforeEach(() => {
  storage = new Map();
  databases = ['web-sync-store', 'matrix-js-sdk::matrix-sdk-crypto'];
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('indexedDB', {
    databases: async () => databases.map((name) => ({ name })),
    deleteDatabase: (name: string) => {
      const request = {} as { onsuccess?: () => void };
      queueMicrotask(() => {
        databases = databases.filter((item) => item !== name);
        request.onsuccess?.();
      });
      return request;
    },
  });
  setFallbackSession('secret-token', 'DEVICE', ALICE, URL);
  storage.set('settings', '{"theme":"dark"}');
});
afterEach(() => vi.unstubAllGlobals());

describe('an expired session', () => {
  it('drops the token and remembers whose keys stay, without anything secret', async () => {
    await expireSession();
    expect(getFallbackSession()).toBeUndefined();
    expect(getExpiredSession()).toEqual({ baseUrl: URL, userId: ALICE, deviceId: 'DEVICE' });
    expect([...storage.values()].join()).not.toContain('secret-token');
    expect(storage.has('settings')).toBe(true);
    expect(databases).toHaveLength(2);
  });

  it('asks only its own server for the same device', async () => {
    expect(getExpiredDeviceId(URL)).toBeUndefined();
    await expireSession();
    expect(getExpiredDeviceId(`${URL}/`)).toBe('DEVICE');
    expect(getExpiredDeviceId('https://other.example')).toBeUndefined();
  });

  it('keeps the data for the same person on the same device', async () => {
    await expireSession();
    await startSession('new-token', 'DEVICE', ALICE, URL);
    expect(databases).toHaveLength(2);
    expect(storage.has('settings')).toBe(true);
    expect(getExpiredSession()).toBeUndefined();
    expect(getFallbackSession()?.accessToken).toBe('new-token');
  });

  it.each([
    ['another person', 'DEVICE', '@bob:example.org'],
    ['another device', 'OTHER', ALICE],
  ])('removes the data for %s', async (_, deviceId, userId) => {
    await expireSession();
    await startSession('new-token', deviceId, userId, URL);
    expect(databases).toEqual([]);
    expect(storage.has('settings')).toBe(false);
    expect(getFallbackSession()).toMatchObject({ userId, deviceId });
  });

  it('ignores a damaged record', () => {
    storage.set('rimpo.expiredSession', '{"userId":1');
    expect(getExpiredSession()).toBeUndefined();
    storage.set('rimpo.expiredSession', '{"userId":1}');
    expect(getExpiredSession()).toBeUndefined();
  });
});

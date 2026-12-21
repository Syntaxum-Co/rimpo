import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Stored = { baseUrl: string; userId: string; deviceId: string; accessToken: string };

const alice: Stored = {
  baseUrl: 'https://matrix.example.org',
  userId: '@alice:example.org',
  deviceId: 'DEVICE',
  accessToken: 'secret-token',
};
const PLAINTEXT_KEYS = [
  'cinny_access_token',
  'cinny_device_id',
  'cinny_user_id',
  'cinny_hs_base_url',
];

let storage: Map<string, string>;
/** What the platform's store holds; survives reloads and localStorage.clear(). */
let vault: Stored | null;
let calls: string[];
/** Overrides one command, e.g. to fail or to hang. */
let override: Record<string, (args?: { session: Stored }) => Promise<unknown>>;

const localStorageMock = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storage.set(key, value);
  },
  removeItem: (key: string) => {
    storage.delete(key);
  },
  clear: () => storage.clear(),
};

const invoke = async (command: string, args?: { session: Stored }) => {
  calls.push(command);
  if (override[command]) return override[command](args);
  if (command === 'load_session') return vault && { ...vault };
  if (command === 'save_session') vault = { ...args!.session };
  if (command === 'clear_session') vault = null;
  return null;
};

/** Fresh modules over the same storage, as after a reload. */
const start = async (native = true) => {
  vi.resetModules();
  vi.stubGlobal('localStorage', localStorageMock);
  vi.stubGlobal('window', {
    localStorage: localStorageMock,
    ...(native && { __TAURI_INTERNALS__: { invoke } }),
  });
  return { ...(await import('./sessions')), ...(await import('./nativeSession')) };
};

const signIn = (app: Awaited<ReturnType<typeof start>>, session = alice) =>
  app.setFallbackSession(session.accessToken, session.deviceId, session.userId, session.baseUrl);

const putPlaintext = () => {
  storage.set('cinny_access_token', alice.accessToken);
  storage.set('cinny_device_id', alice.deviceId);
  storage.set('cinny_user_id', alice.userId);
  storage.set('cinny_hs_base_url', alice.baseUrl);
};
const plaintextKeys = () => PLAINTEXT_KEYS.filter((key) => storage.has(key));
const fail = (code: string) => () => Promise.reject(code);
const hang = () => Promise.race<never>([]);

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  storage = new Map();
  vault = null;
  calls = [];
  override = {};
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  // Whatever went wrong, no log line and no marker carries the token.
  expect(JSON.stringify(warn.mock.calls)).not.toContain(alice.accessToken);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('on the web', () => {
  it('keeps the session in localStorage as before and never calls the native side', async () => {
    const app = await start(false);
    await app.loadStoredSession();
    signIn(app);
    expect([...storage.keys()].sort()).toEqual([...PLAINTEXT_KEYS].sort());
    expect(app.getFallbackSession()).toEqual({ ...alice, fallbackSdkStores: true });
    await app.clearStoredSession();
    expect(storage.size).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe('signing in on a native app', () => {
  it('is readable at once and ends up only in secure storage', async () => {
    const app = await start();
    await app.loadStoredSession();
    const version = app.getFallbackSessionVersion();
    signIn(app);
    expect(app.getFallbackSession()?.accessToken).toBe(alice.accessToken);
    expect(app.getFallbackSessionVersion()).toBeGreaterThan(version);
    await vi.waitFor(() => expect(app.getNativeSessionStorage()).toBe('secure'));
    expect(vault).toEqual(alice);
    expect(JSON.stringify([...storage])).not.toContain(alice.accessToken);

    const reloaded = await start();
    expect(reloaded.getFallbackSession()).toBeUndefined();
    await reloaded.loadStoredSession();
    expect(reloaded.getFallbackSession()).toEqual({ ...alice, fallbackSdkStores: true });
    expect(reloaded.getNativeSessionStorage()).toBe('secure');
  });

  it.each(['unavailable', 'too_large'])(
    'falls back to localStorage, says so, and moves the session later (%s)',
    async (code) => {
      override.save_session = fail(code);
      const app = await start();
      await app.loadStoredSession();
      signIn(app);
      await vi.waitFor(() => expect(app.getNativeSessionStorage()).toBe('plaintext'));
      expect(plaintextKeys()).toHaveLength(4);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(code));

      override = {};
      const reloaded = await start();
      await reloaded.loadStoredSession();
      expect(reloaded.getNativeSessionStorage()).toBe('secure');
      expect(reloaded.getFallbackSession()?.accessToken).toBe(alice.accessToken);
      expect(plaintextKeys()).toEqual([]);
    }
  );
});

describe('migrating a localStorage session', () => {
  it('writes, reads back, and only then deletes the plaintext', async () => {
    putPlaintext();
    override.load_session = async () => {
      expect(plaintextKeys()).toHaveLength(4);
      return vault;
    };
    const app = await start();
    await app.loadStoredSession();
    expect(calls).toEqual(['save_session', 'load_session']);
    expect(vault).toEqual(alice);
    expect(plaintextKeys()).toEqual([]);
    expect(app.getFallbackSession()?.accessToken).toBe(alice.accessToken);
  });

  it.each<[string, () => void]>([
    [
      'the write fails',
      () => {
        override.save_session = fail('unavailable');
      },
    ],
    [
      'the read fails',
      () => {
        override.load_session = fail('unreadable');
      },
    ],
    [
      'nothing was stored',
      () => {
        override.load_session = async () => null;
      },
    ],
    [
      'something else was stored',
      () => {
        override.load_session = async () => ({ ...alice, accessToken: 'other' });
      },
    ],
  ])('keeps the session and its plaintext when %s', async (_, arrange) => {
    putPlaintext();
    arrange();
    const app = await start();
    await app.loadStoredSession();
    expect(app.getFallbackSession()?.accessToken).toBe(alice.accessToken);
    expect(app.getNativeSessionStorage()).toBe('plaintext');
    expect(plaintextKeys()).toHaveLength(4);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not wait forever for a locked keychain', async () => {
    putPlaintext();
    override.save_session = hang;
    const app = await start();
    const loading = app.loadStoredSession();
    await vi.advanceTimersByTimeAsync(5000);
    await loading;
    expect(app.getFallbackSession()?.accessToken).toBe(alice.accessToken);
    expect(plaintextKeys()).toHaveLength(4);
  });
});

describe('loading a stored session', () => {
  const signedIn = async () => {
    const app = await start();
    signIn(app);
    await vi.waitFor(() => expect(app.getNativeSessionStorage()).toBe('secure'));
  };

  it.each<[string, () => void]>([
    [
      'the storage is locked',
      () => {
        override.load_session = fail('unavailable');
      },
    ],
    [
      'the entry is gone',
      () => {
        vault = null;
      },
    ],
    [
      'the entry is another session',
      () => {
        vault = { ...alice, deviceId: 'OTHER' };
      },
    ],
  ])('rejects instead of looking signed out when %s, and recovers', async (_, arrange) => {
    await signedIn();
    const stored = vault;
    arrange();
    const app = await start();
    await expect(app.loadStoredSession()).rejects.toBeDefined();
    expect(calls).not.toContain('clear_session');

    override = {};
    vault = stored;
    const retried = await start();
    await retried.loadStoredSession();
    expect(retried.getFallbackSession()?.accessToken).toBe(alice.accessToken);
  });

  it('ignores a session left in the keychain by a profile that no longer exists', async () => {
    vault = { ...alice };
    const app = await start();
    await app.loadStoredSession();
    expect(app.getFallbackSession()).toBeUndefined();
    expect(vault).toEqual(alice);
  });
});

describe('signing out', () => {
  it('clears localStorage, memory and secure storage', async () => {
    const app = await start();
    signIn(app);
    await app.clearStoredSession();
    expect(app.getFallbackSession()).toBeUndefined();
    expect(vault).toBeNull();
    expect(storage.size).toBe(0);
  });

  it('is not undone by a sign-in that was still being stored', async () => {
    const app = await start();
    let failSave: (code: string) => void = () => undefined;
    override.save_session = () =>
      new Promise((_, reject) => {
        failSave = reject;
      });
    signIn(app);
    await vi.waitFor(() => expect(calls).toContain('save_session'));
    const signedOut = app.clearStoredSession();
    failSave('unavailable');
    await signedOut;
    expect(calls[calls.length - 1]).toBe('clear_session');
    expect(storage.size).toBe(0);
    expect(app.getFallbackSession()).toBeUndefined();
  });

  it('signs out even if secure storage refuses, and clears it on the next start', async () => {
    const app = await start();
    signIn(app);
    await vi.waitFor(() => expect(app.getNativeSessionStorage()).toBe('secure'));
    override.clear_session = fail('unavailable');
    await app.clearStoredSession();
    expect(vault).toEqual(alice);

    override = {};
    const reloaded = await start();
    await reloaded.loadStoredSession();
    expect(reloaded.getFallbackSession()).toBeUndefined();
    await vi.waitFor(() => expect(storage.size).toBe(0));
    expect(vault).toBeNull();
  });

  it('does not hang on a store that never answers', async () => {
    const app = await start();
    signIn(app);
    override.clear_session = hang;
    const signedOut = app.clearStoredSession();
    await vi.advanceTimersByTimeAsync(5000);
    await signedOut;
    expect(app.getFallbackSession()).toBeUndefined();
    expect(plaintextKeys()).toEqual([]);
  });
});

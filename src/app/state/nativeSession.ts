import {
  StoredSession,
  readPlaintextSession,
  removePlaintextSession,
  writePlaintextSession,
} from './plaintextSession';

/**
 * The session of the native apps, kept in the platform's secure storage by the three commands
 * in src-tauri/src/session. This module holds the copy that synchronous readers use.
 */

type Invoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

export const isNativeApp = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// What `invoke` from @tauri-apps/api/core calls.
const invoke: Invoke = (command, args) =>
  (window as unknown as { __TAURI_INTERNALS__: { invoke: Invoke } }).__TAURI_INTERNALS__.invoke(
    command,
    args
  );

/**
 * Names the session that secure storage holds, with nothing secret in it. A keychain outlives
 * the page's storage (an uninstall, a wiped profile), and a session without this page's
 * encryption keys must not be picked up again, so only the session named here is loaded.
 */
const MARKER_KEY = 'rimpo.secureSession';
/** Set while a sign-out has not yet been confirmed by secure storage; retried on start. */
const CLEAR_PENDING_KEY = 'rimpo.secureSessionClear';

const markerOf = (session: StoredSession) => `${session.userId}|${session.deviceId}`;

const same = (a: StoredSession, b: StoredSession | null) =>
  a.accessToken === b?.accessToken &&
  a.deviceId === b.deviceId &&
  a.userId === b.userId &&
  a.baseUrl === b.baseUrl;

const TIMEOUT_MS = 5000;

const withTimeout = <T>(promise: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/** The storage's error code, or a word of ours. Never anything that could hold the session. */
const reason = (error: unknown): string => {
  if (error instanceof Error) return error.message === 'timeout' ? 'timeout' : 'error';
  return typeof error === 'string' && /^[a-z_]{1,20}$/.test(error) ? error : 'error';
};

/**
 * Where the current session is kept. `plaintext` means secure storage did not take it and it
 * is in localStorage, like on the web.
 */
export type NativeSessionStorage = 'none' | 'secure' | 'plaintext';

let current: StoredSession | undefined;
let storage: NativeSessionStorage = 'none';

export const getNativeSession = (): StoredSession | undefined => current;
export const getNativeSessionStorage = (): NativeSessionStorage => storage;

// Writes happen in the order they were asked for, so a sign-out cannot overtake a sign-in.
let queue: Promise<unknown> = Promise.resolve();
const inOrder = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = queue.then(() => withTimeout(operation()));
  queue = result.catch(() => undefined);
  return result;
};

/**
 * Moves `session` into secure storage: write, read back, and only then drop the plaintext.
 * If any step fails the session stays (or is put) in localStorage and the user keeps working.
 */
const secure = async (session: StoredSession): Promise<void> => {
  let failure: string | undefined;
  try {
    await inOrder(async () => {
      await invoke('save_session', { session });
      if (!same(session, await invoke<StoredSession | null>('load_session'))) {
        throw new Error('mismatch');
      }
    });
  } catch (error) {
    failure = reason(error);
  }
  // Signed out, or signed in again, in the meantime.
  if (current !== session) return;

  if (failure === undefined) {
    localStorage.setItem(MARKER_KEY, markerOf(session));
    removePlaintextSession();
    storage = 'secure';
    return;
  }
  writePlaintextSession(session);
  localStorage.removeItem(MARKER_KEY);
  storage = 'plaintext';
  console.warn(
    `Secure storage is unavailable (${failure}). The session is kept unencrypted in this app's local storage; moving it is tried again on the next start.`
  );
};

const clearSecureStorage = async (): Promise<void> => {
  try {
    await inOrder(() => invoke('clear_session'));
  } catch (error) {
    console.warn(`Could not clear secure storage (${reason(error)}); trying again on next start.`);
    return;
  }
  localStorage.removeItem(CLEAR_PENDING_KEY);
};

/** Fills the in-memory copy. Rejects when a session is stored but cannot be read. */
export const loadNativeSession = async (): Promise<void> => {
  // Plaintext wins: it is there from before secure storage, or because that failed.
  const plaintext = readPlaintextSession();
  if (plaintext) {
    current = plaintext;
    storage = 'plaintext';
    localStorage.removeItem(CLEAR_PENDING_KEY);
    await secure(plaintext);
    return;
  }

  const marker = localStorage.getItem(MARKER_KEY);
  if (marker) {
    // No timeout: the system may be asking the user to unlock the keychain.
    const session = await invoke<StoredSession | null>('load_session');
    if (!session || markerOf(session) !== marker) throw new Error('missing');
    current = session;
    storage = 'secure';
    localStorage.removeItem(CLEAR_PENDING_KEY);
    return;
  }

  if (localStorage.getItem(CLEAR_PENDING_KEY)) clearSecureStorage();
};

/** After signing in. Readers see the session at once; storing it goes on in the background. */
export const storeNativeSession = (session: StoredSession): Promise<void> => {
  current = session;
  storage = 'none';
  removePlaintextSession();
  localStorage.removeItem(CLEAR_PENDING_KEY);
  // Before the write, so a reload in between still finds a write that went through.
  localStorage.setItem(MARKER_KEY, markerOf(session));
  return secure(session);
};

/** After signing out, once localStorage is empty. Never rejects and never waits for long. */
export const clearNativeSession = async (): Promise<void> => {
  current = undefined;
  storage = 'none';
  removePlaintextSession();
  localStorage.removeItem(MARKER_KEY);
  localStorage.setItem(CLEAR_PENDING_KEY, '1');
  await clearSecureStorage();
};

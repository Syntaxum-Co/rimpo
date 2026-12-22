import { clearLocalStorage } from '../languages';
import { expireStoredSession, getFallbackSession, setFallbackSession } from './sessions';

/**
 * A server can end a session but let the device keep its data (`soft_logout`). The encryption
 * keys then stay on this device, and signing in again with the same device ID opens them.
 * This remembers whose they are. It holds no secret.
 */
export type ExpiredSession = { baseUrl: string; userId: string; deviceId: string };

const EXPIRED_KEY = 'rimpo.expiredSession';

const sameServer = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');

export const getExpiredSession = (): ExpiredSession | undefined => {
  try {
    const value = JSON.parse(localStorage.getItem(EXPIRED_KEY) ?? 'null');
    const { baseUrl, userId, deviceId } = value ?? {};
    if ([baseUrl, userId, deviceId].every((item) => typeof item === 'string' && item)) {
      return { baseUrl, userId, deviceId };
    }
  } catch {
    // Not ours, or damaged: the same as none.
  }
  return undefined;
};

/** Drops the access token and keeps everything else for the next sign-in. */
export const expireSession = async (): Promise<void> => {
  const session = getFallbackSession();
  if (session) {
    const { baseUrl, userId, deviceId } = session;
    localStorage.setItem(EXPIRED_KEY, JSON.stringify({ baseUrl, userId, deviceId }));
  }
  await expireStoredSession();
};

/** The device ID to ask for when signing in to `baseUrl`, so the kept keys still belong to it. */
export const getExpiredDeviceId = (baseUrl: string): string | undefined => {
  const expired = getExpiredSession();
  return expired && sameServer(expired.baseUrl, baseUrl) ? expired.deviceId : undefined;
};

const deleteDatabase = (name: string) =>
  new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });

/**
 * Stores the session of a sign-in or registration. What an expired session left behind is kept
 * only for the same person on the same device: anyone else must not inherit it, and its keys
 * would not work with another device ID.
 */
export const startSession = async (
  accessToken: string,
  deviceId: string,
  userId: string,
  baseUrl: string
): Promise<void> => {
  const expired = getExpiredSession();
  if (expired && (expired.userId !== userId || expired.deviceId !== deviceId)) {
    const databases = await indexedDB.databases();
    await Promise.all(databases.map(({ name }) => (name ? deleteDatabase(name) : undefined)));
    clearLocalStorage();
  }
  localStorage.removeItem(EXPIRED_KEY);
  setFallbackSession(accessToken, deviceId, userId, baseUrl);
};

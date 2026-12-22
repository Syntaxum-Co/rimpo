/** The four values a signed-in session needs. */
export type StoredSession = {
  baseUrl: string;
  userId: string;
  deviceId: string;
  accessToken: string;
};

/**
 * The session in localStorage, readable by anyone who can read the profile's files. The web
 * build has no other place; native apps only use it when secure storage is unavailable.
 */
const KEYS: Record<keyof StoredSession, string> = {
  accessToken: 'cinny_access_token',
  deviceId: 'cinny_device_id',
  userId: 'cinny_user_id',
  baseUrl: 'cinny_hs_base_url',
};

export const readPlaintextSession = (): StoredSession | undefined => {
  const baseUrl = localStorage.getItem(KEYS.baseUrl);
  const userId = localStorage.getItem(KEYS.userId);
  const deviceId = localStorage.getItem(KEYS.deviceId);
  const accessToken = localStorage.getItem(KEYS.accessToken);
  if (!baseUrl || !userId || !deviceId || !accessToken) return undefined;
  return { baseUrl, userId, deviceId, accessToken };
};

export const writePlaintextSession = (session: StoredSession) => {
  localStorage.setItem(KEYS.accessToken, session.accessToken);
  localStorage.setItem(KEYS.deviceId, session.deviceId);
  localStorage.setItem(KEYS.userId, session.userId);
  localStorage.setItem(KEYS.baseUrl, session.baseUrl);
};

export const removePlaintextSession = () => {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
};

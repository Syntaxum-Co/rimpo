// import { atom } from 'jotai';
// import {
//   atomWithLocalStorage,
//   getLocalStorageItem,
//   setLocalStorageItem,
// } from './utils/atomWithLocalStorage';

import { signedOut } from '../plugins/android/ui';
import { clearLocalStorage } from '../languages';
import {
  clearNativeSession,
  getNativeSession,
  isNativeApp,
  loadNativeSession,
  storeNativeSession,
} from './nativeSession';
import {
  readPlaintextSession,
  removePlaintextSession,
  writePlaintextSession,
} from './plaintextSession';

export type Session = {
  baseUrl: string;
  userId: string;
  deviceId: string;
  accessToken: string;
  expiresInMs?: number;
  refreshToken?: string;
  fallbackSdkStores?: boolean;
};

export type Sessions = Session[];
export type SessionStoreName = {
  sync: string;
  crypto: string;
};

/**
 * Migration code for old session
 */
// const FALLBACK_STORE_NAME: SessionStoreName = {
//   sync: 'web-sync-store',
//   crypto: 'crypto-store',
// } as const;

// Bumped whenever this tab stores or removes the session, so readers can cache it.
let fallbackSessionVersion = 0;
export const getFallbackSessionVersion = (): number => fallbackSessionVersion;

/**
 * Native apps keep the session in the platform's secure storage. Call this once, before React
 * renders, so the synchronous reads below find it. On the web there is nothing to load.
 * Rejects when a session is known to be stored but could not be read.
 */
export const loadStoredSession = async (): Promise<void> => {
  if (!isNativeApp()) return;
  await loadNativeSession();
  fallbackSessionVersion += 1;
};

export function setFallbackSession(
  accessToken: string,
  deviceId: string,
  userId: string,
  baseUrl: string
) {
  const session = { baseUrl, userId, deviceId, accessToken };
  if (isNativeApp()) storeNativeSession(session);
  else writePlaintextSession(session);
  fallbackSessionVersion += 1;
}

/** Signs this device out: empties localStorage and, in native apps, the secure storage. */
export const clearStoredSession = async (): Promise<void> => {
  signedOut();
  clearLocalStorage();
  fallbackSessionVersion += 1;
  if (isNativeApp()) await clearNativeSession();
};

/** Removes only the session; the caller keeps this device's data for the next sign-in. */
export const expireStoredSession = async (): Promise<void> => {
  removePlaintextSession();
  fallbackSessionVersion += 1;
  if (isNativeApp()) await clearNativeSession();
};

export const getFallbackSession = (): Session | undefined => {
  const session = isNativeApp() ? getNativeSession() : readPlaintextSession();
  return session && { ...session, fallbackSdkStores: true };
};
/**
 * End of migration code for old session
 */

// export const getSessionStoreName = (session: Session): SessionStoreName => {
//   if (session.fallbackSdkStores) {
//     return FALLBACK_STORE_NAME;
//   }

//   return {
//     sync: `sync${session.userId}`,
//     crypto: `crypto${session.userId}`,
//   };
// };

// export const MATRIX_SESSIONS_KEY = 'matrixSessions';
// const baseSessionsAtom = atomWithLocalStorage<Sessions>(
//   MATRIX_SESSIONS_KEY,
//   (key) => {
//     const defaultSessions: Sessions = [];
//     const sessions = getLocalStorageItem(key, defaultSessions);

//     // Before multi account support session was stored
//     // as multiple item in local storage.
//     // So we need these migration code.
//     const fallbackSession = getFallbackSession();
//     if (fallbackSession) {
//       removeFallbackSession();
//       sessions.push(fallbackSession);
//       setLocalStorageItem(key, sessions);
//     }
//     return sessions;
//   },
//   (key, value) => {
//     setLocalStorageItem(key, value);
//   }
// );

// export type SessionsAction =
//   | {
//       type: 'PUT';
//       session: Session;
//     }
//   | {
//       type: 'DELETE';
//       session: Session;
//     };

// export const sessionsAtom = atom<Sessions, [SessionsAction], undefined>(
//   (get) => get(baseSessionsAtom),
//   (get, set, action) => {
//     if (action.type === 'PUT') {
//       const sessions = [...get(baseSessionsAtom)];
//       const sessionIndex = sessions.findIndex(
//         (session) => session.userId === action.session.userId
//       );
//       if (sessionIndex === -1) {
//         sessions.push(action.session);
//       } else {
//         sessions.splice(sessionIndex, 1, action.session);
//       }
//       set(baseSessionsAtom, sessions);
//       return;
//     }
//     if (action.type === 'DELETE') {
//       const sessions = get(baseSessionsAtom).filter(
//         (session) => session.userId !== action.session.userId
//       );
//       set(baseSessionsAtom, sessions);
//     }
//   }
// );

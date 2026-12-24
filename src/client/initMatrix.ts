import { createClient, MatrixClient, IndexedDBStore, IndexedDBCryptoStore } from 'matrix-js-sdk';

import { cryptoCallbacks } from './secretStorageKeys';
import { clearNavToActivePathStore } from '../app/state/navToActivePath';
import { clearStoredSession } from '../app/state/sessions';
import { pushSessionToSW } from '../sw-session';
import { forgetDrafts } from '../app/features/day/noteDrafts';
import { notesRoomName } from '../app/features/notes/notesRoom';

type Session = {
  baseUrl: string;
  accessToken: string;
  userId: string;
  deviceId: string;
};

const THREAD_SUPPORT_STORE_KEY = 'rimpoThreadSupportStore';

export const initClient = async (session: Session): Promise<MatrixClient> => {
  const indexedDBStore = new IndexedDBStore({
    indexedDB: global.indexedDB,
    localStorage: global.localStorage,
    dbName: 'web-sync-store',
  });

  const legacyCryptoStore = new IndexedDBCryptoStore(global.indexedDB, 'crypto-store');

  // The sync cache written before thread support placed thread replies in the main
  // timeline. Drop it once so the SDK rebuilds rooms and threads from a fresh sync.
  if (localStorage.getItem(THREAD_SUPPORT_STORE_KEY) !== 'true') {
    await indexedDBStore.deleteAllData();
    localStorage.setItem(THREAD_SUPPORT_STORE_KEY, 'true');
  }

  const mx: MatrixClient = createClient({
    baseUrl: session.baseUrl,
    accessToken: session.accessToken,
    userId: session.userId,
    store: indexedDBStore,
    cryptoStore: legacyCryptoStore,
    deviceId: session.deviceId,
    timelineSupport: true,
    cryptoCallbacks: cryptoCallbacks as any,
    verificationMethods: ['m.sas.v1'],
    roomNameGenerator: (roomId) => notesRoomName(mx, roomId),
  });

  await indexedDBStore.startup();
  await mx.initRustCrypto();

  mx.setMaxListeners(50);

  return mx;
};

export const startClient = async (mx: MatrixClient) => {
  await mx.startClient({
    lazyLoadMembers: true,
    // Thread replies live in their own timelines (room.getThread) instead of the main one.
    threadSupport: true,
  });
};

export const clearCacheAndReload = async (mx: MatrixClient) => {
  mx.stopClient();
  clearNavToActivePathStore(mx.getSafeUserId());
  await mx.store.deleteAllData();
  window.location.reload();
};

export const logoutClient = async (mx: MatrixClient) => {
  pushSessionToSW();
  mx.stopClient();
  try {
    await mx.logout();
  } catch {
    // ignore if failed to logout
  }
  await mx.clearStores();
  // Signing out ends whatever happens to them.
  await forgetDrafts().catch(() => undefined);
  await clearStoredSession();
  window.location.reload();
};

export const clearLoginData = async () => {
  const dbs = await window.indexedDB.databases();

  dbs.forEach((idbInfo) => {
    const { name } = idbInfo;
    if (name) {
      window.indexedDB.deleteDatabase(name);
    }
  });

  await clearStoredSession();
  window.location.reload();
};

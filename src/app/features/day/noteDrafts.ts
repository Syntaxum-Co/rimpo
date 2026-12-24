import type { NoteDraft } from './noteSession';

/*
 * Text of pages that the server doesn't have yet, so that closing the app doesn't lose it. It is
 * encrypted with a key that this browser keeps and never gives out, not even to this app, because
 * the database is a file on the device. It is gone once the page is saved, and at sign-out.
 * Without these browser features the text stays in memory, as before.
 */
const DATABASE = 'rimpo-note-drafts';
const STORE = 'drafts';
const KEY = 'key';

type Sealed = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
export type StoredDraft = NoteDraft & { id: string; tab: string };

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const inStore = async <T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    // An open one would hold up its deletion.
    database.close();
  }
};

const getKey = async (): Promise<CryptoKey> => {
  const known = await inStore<CryptoKey | undefined>('readonly', (store) => store.get(KEY));
  if (known) return known;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  // Another tab may just have made one: the first stays.
  return inStore('readwrite', (store) => store.add(made, KEY)).then(
    () => made,
    () => inStore<CryptoKey>('readonly', (store) => store.get(KEY))
  );
};

const prefixOf = (userId: string) => `${userId} `;

// One after another, so an older text never lands on a newer one.
let last: Promise<unknown> = Promise.resolve();
let signedOut = false;
const inTurn = (work: () => Promise<unknown>): Promise<void> => {
  const next = last.then(async () => {
    if (!signedOut) await work();
  });
  last = next.catch(() => undefined);
  return last as Promise<void>;
};

export const putDraft = (userId: string, draft: StoredDraft): Promise<void> =>
  inTurn(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const text = new TextEncoder().encode(JSON.stringify(draft));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), text);
    const sealed: Sealed = { iv, data };
    await inStore('readwrite', (store) => store.put(sealed, prefixOf(userId) + draft.id));
  });

export const dropDraft = (userId: string, id: string): Promise<void> =>
  inTurn(() => inStore('readwrite', (store) => store.delete(prefixOf(userId) + id)));

/** Once everything asked for so far is on the device. */
export const draftsWritten = (): Promise<unknown> => last;

export const readDrafts = async (userId: string): Promise<StoredDraft[]> => {
  const prefix = prefixOf(userId);
  const mine = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  const sealed = await inStore<Sealed[]>('readonly', (store) => store.getAll(mine));
  if (sealed.length === 0) return [];
  const key = await getKey();
  const drafts = await Promise.all(
    sealed.map(async ({ iv, data }) => {
      try {
        const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
        return [JSON.parse(new TextDecoder().decode(text)) as StoredDraft];
      } catch {
        return [];
      }
    })
  );
  return drafts.flat();
};

/** At sign-out: nothing of them is left on the device, and nothing more is written. */
export const forgetDrafts = async (): Promise<void> => {
  signedOut = true;
  await last;
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DATABASE);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    // Another tab is writing; it is deleted when that ends.
    request.onblocked = () => resolve();
  });
};

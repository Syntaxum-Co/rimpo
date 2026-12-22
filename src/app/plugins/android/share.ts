// What other apps share with rimpo (see src-tauri/android-overlay/SharedContent.kt).
type ShareBridge = {
  postMessage(message: string): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
};

declare global {
  interface Window {
    rimpoAndroidShare?: ShareBridge;
  }
}

/** Dispatched by the activity when something new was shared. */
export const SHARE_EVENT = 'rimpo-share';

/** `size` is -1 when the other app does not say. */
export type SharedFile = { name: string; mime: string; size: number };
export type Share = {
  id: number;
  text?: string;
  /** Set for a reply that a notification could not send: the room it was written for. */
  room?: string;
  files: SharedFile[];
};

const bridge = () => (typeof window === 'undefined' ? undefined : window.rimpoAndroidShare);

let lastRequest = 0;

const ask = (target: ShareBridge, message: Record<string, unknown>) =>
  new Promise<Record<string, unknown>>((resolve) => {
    lastRequest += 1;
    const request = lastRequest;
    const listener = ({ data }: { data: unknown }) => {
      try {
        const answer = JSON.parse(String(data));
        if (answer.request !== request) return;
        target.removeEventListener('message', listener);
        resolve(answer);
      } catch {
        // Not an answer.
      }
    };
    target.addEventListener('message', listener);
    target.postMessage(JSON.stringify({ request, ...message }));
  });

/** What is waiting to be placed in a room. It stays there until `dropShare`. */
export const takeShare = async (): Promise<Share | undefined> => {
  const target = bridge();
  if (!target) return undefined;
  const share = (await ask(target, { type: 'take' })).share as
    | (Omit<Share, 'text' | 'room'> & { text: string | null; room: string | null })
    | undefined;
  if (!share) return undefined;
  return { ...share, text: share.text ?? undefined, room: share.room ?? undefined };
};

export const dropShare = (id: number): void => {
  bridge()?.postMessage(JSON.stringify({ type: 'drop', id }));
};

export class SharedFileTooLarge extends Error {}

/** Reads one file, a part at a time. Stops with `SharedFileTooLarge` past `maxBytes`. */
export const readSharedFile = async (
  share: Share,
  index: number,
  maxBytes: number
): Promise<File> => {
  const target = bridge();
  if (!target) throw new Error('No Android bridge');
  const { name, mime } = share.files[index];
  const parts: Blob[] = [];
  let size = 0;
  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const answer = await ask(target, {
      type: 'read',
      id: share.id,
      file: index,
      first: parts.length === 0,
    });
    if (answer.state === 'end') return new File(parts, name, { type: mime });
    if (answer.state !== 'data') throw new Error('The shared file could not be read');
    const bytes = Uint8Array.from(atob(String(answer.data)), (char) => char.charCodeAt(0));
    size += bytes.length;
    if (size > maxBytes) throw new SharedFileTooLarge();
    // A Blob each, so the browser may keep a large file out of the page's memory.
    parts.push(new Blob([bytes]));
  }
};

// Saves files through the Android activity (see src-tauri/android-overlay/FileExport.kt).
type FilesBridge = {
  postMessage(message: string): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
};

declare global {
  interface Window {
    rimpoAndroidFiles?: FilesBridge;
  }
}

const bridge = () => (typeof window === 'undefined' ? undefined : window.rimpoAndroidFiles);

export const canSaveWithAndroid = (): boolean => bridge() !== undefined;

/** A multiple of 3, so that every chunk is whole base64 without padding inside the file. */
const CHUNK_BYTES = 3 * 256 * 1024;

const toBase64 = async (chunk: Blob): Promise<string> => {
  const bytes = new Uint8Array(await chunk.arrayBuffer());
  let text = '';
  // In parts: a call takes only so many arguments.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(text);
};

let lastId = 0;

const send = async (files: FilesBridge, blob: Blob, name: string): Promise<boolean> => {
  lastId += 1;
  const id = lastId;
  let settle: ((state: string) => void) | undefined;
  const listener = ({ data }: { data: unknown }) => {
    try {
      const answer = JSON.parse(String(data));
      if (answer.id === id) settle?.(String(answer.state));
    } catch {
      // Not an answer.
    }
  };
  /** Sends one step and waits for its answer: the file never piles up in memory. */
  const ask = (message: Record<string, unknown>) =>
    new Promise<string>((resolve) => {
      settle = resolve;
      files.postMessage(JSON.stringify({ id, ...message }));
    });

  files.addEventListener('message', listener);
  try {
    const opened = await ask({ type: 'open', name, mime: blob.type.split(';')[0].trim() });
    if (opened === 'cancelled') return false;
    if (opened !== 'ready') throw new Error('The file could not be saved');
    for (let start = 0; start < blob.size; start += CHUNK_BYTES) {
      // eslint-disable-next-line no-await-in-loop
      const data = await toBase64(blob.slice(start, start + CHUNK_BYTES)).catch((error) => {
        files.postMessage(JSON.stringify({ id, type: 'abort' }));
        throw error;
      });
      // eslint-disable-next-line no-await-in-loop
      if ((await ask({ type: 'chunk', data })) !== 'ready') {
        throw new Error('The file could not be saved');
      }
    }
    if ((await ask({ type: 'close' })) !== 'done') throw new Error('The file could not be saved');
    return true;
  } finally {
    files.removeEventListener('message', listener);
  }
};

let queue: Promise<unknown> = Promise.resolve();

/** Asks where to save the file and writes it there, one file at a time. False if cancelled. */
export const saveWithAndroid = (blob: Blob, name: string): Promise<boolean> => {
  const files = bridge();
  if (!files) return Promise.reject(new Error('No Android bridge'));
  const saved = queue.then(() => send(files, blob, name));
  queue = saved.catch(() => undefined);
  return saved;
};

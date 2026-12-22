import { afterEach, describe, expect, it } from 'vitest';
import { dropShare, readSharedFile, SharedFileTooLarge, takeShare } from './share';

type Message = { request: number; type: string; id?: number; file?: number; first?: boolean };
type Listener = (event: { data: unknown }) => void;

const globals = globalThis as { window?: unknown };
afterEach(() => {
  delete globals.window;
});

/** Stands in for SharedContent.kt with one share of two files. */
const installBridge = (chunks: string[][]) => {
  const messages: Message[] = [];
  const listeners = new Set<Listener>();
  const at = chunks.map(() => 0);
  const answer = ({ type, file = 0, first }: Message) => {
    if (type === 'take') {
      const files = chunks.map((_, index) => ({
        name: `${index}.txt`,
        mime: 'text/plain',
        size: -1,
      }));
      return { share: { id: 7, text: null, room: null, files } };
    }
    if (first) at[file] = 0;
    const data = chunks[file][at[file]];
    at[file] += 1;
    if (data === 'broken') return { state: 'error' };
    return data === undefined ? { state: 'end' } : { state: 'data', data: btoa(data) };
  };
  globals.window = {
    rimpoAndroidShare: {
      postMessage: (text: string) => {
        const message: Message = JSON.parse(text);
        messages.push(message);
        if (message.type === 'drop') return;
        const data = JSON.stringify({ request: message.request, ...answer(message) });
        setTimeout(() => listeners.forEach((listener) => listener({ data })));
      },
      addEventListener: (_: string, listener: Listener) => listeners.add(listener),
      removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
    },
  };
  return { messages, listeners };
};

const take = async () => {
  const share = await takeShare();
  if (!share) throw new Error('Nothing shared');
  return share;
};

describe('what other apps share', () => {
  it('is nothing without the Android app', async () => {
    globals.window = {};
    await expect(takeShare()).resolves.toBeUndefined();
    dropShare(1);
  });

  it('is read whole, each file apart, and dropped', async () => {
    const { messages, listeners } = installBridge([['ab', 'c'], []]);
    const share = await take();
    expect(share).toMatchObject({ id: 7, text: undefined, room: undefined });
    const file = await readSharedFile(share, 0, 10);
    expect([file.name, file.type, await file.text()]).toEqual(['0.txt', 'text/plain', 'abc']);
    expect((await readSharedFile(share, 1, 10)).size).toBe(0);
    dropShare(share.id);
    expect(messages.at(-1)).toEqual({ type: 'drop', id: 7 });
    expect(listeners.size).toBe(0);
  });

  it('stops at the largest size, and starts over on the next try', async () => {
    installBridge([['abc', 'def', 'ghi']]);
    const share = await take();
    await expect(readSharedFile(share, 0, 5)).rejects.toBeInstanceOf(SharedFileTooLarge);
    await expect((await readSharedFile(share, 0, 9)).text()).resolves.toBe('abcdefghi');
  });

  it('says when a file cannot be read', async () => {
    installBridge([['abc', 'broken']]);
    const share = await take();
    await expect(readSharedFile(share, 0, 9)).rejects.toThrow('could not be read');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { saveFile, safeFileName } from '../../utils/saveFile';

type Message = { id: number; type: string; name?: string; mime?: string; data?: string };

const globals = globalThis as { window?: unknown };
afterEach(() => {
  delete globals.window;
});

/** Stands in for FileExport.kt: keeps what it is sent and answers as told. */
const installBridge = (answer: (message: Message) => string) => {
  const messages: Message[] = [];
  const listeners = new Set<(event: { data: unknown }) => void>();
  globals.window = {
    rimpoAndroidFiles: {
      postMessage: (text: string) => {
        const message: Message = JSON.parse(text);
        messages.push(message);
        if (message.type === 'abort') return;
        const data = JSON.stringify({ id: message.id, state: answer(message) });
        setTimeout(() => listeners.forEach((listener) => listener({ data })));
      },
      addEventListener: (_: string, listener: (event: { data: unknown }) => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: (event: { data: unknown }) => void) =>
        listeners.delete(listener),
    },
  };
  return { messages, listeners };
};
const works = ({ type }: Message) => (type === 'close' ? 'done' : 'ready');

describe('saving a file on Android', () => {
  it('writes a large file whole, in chunks', async () => {
    const bytes = new Uint8Array(2_000_001).map((_, index) => (index * 7) % 256);
    const { messages, listeners } = installBridge(works);
    const blob = new Blob([bytes], { type: 'application/pdf; x=1' });
    await expect(saveFile(blob, 'a/b.pdf')).resolves.toBe(true);

    expect(messages[0]).toMatchObject({ type: 'open', name: 'a_b.pdf', mime: 'application/pdf' });
    const chunks = messages.filter(({ type }) => type === 'chunk');
    expect(chunks).toHaveLength(3);
    const written = chunks.map(({ data }) => data).join('');
    expect(written === Buffer.from(bytes).toString('base64')).toBe(true);
    expect(messages.at(-1)?.type).toBe('close');
    expect(listeners.size).toBe(0);
  });

  it('says when the person cancelled, and sends nothing', async () => {
    const { messages } = installBridge(() => 'cancelled');
    await expect(saveFile(new Blob(['x']), 'x.txt')).resolves.toBe(false);
    expect(messages.map(({ type }) => type)).toEqual(['open']);
  });

  it('rejects when writing fails, and the next file still works', async () => {
    let full = true;
    installBridge((message) => (full && message.type === 'chunk' ? 'error' : works(message)));
    await expect(saveFile(new Blob(['x']), 'x.txt')).rejects.toThrow();
    full = false;
    await expect(saveFile(new Blob(['x']), 'x.txt')).resolves.toBe(true);
  });

  it('saves one file at a time', async () => {
    const { messages } = installBridge(works);
    await Promise.all([saveFile(new Blob(['a']), 'a'), saveFile(new Blob(['b']), 'b')]);
    expect(messages.map(({ type }) => type)).toEqual([
      'open',
      'chunk',
      'close',
      'open',
      'chunk',
      'close',
    ]);
  });
});

describe('safeFileName', () => {
  it('drops paths, hidden characters and leading dots', () => {
    expect(safeFileName('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(safeFileName('photo\u202egnp.exe')).toBe('photognp.exe');
    expect(safeFileName(' \n ')).toBe('file');
    expect(safeFileName('Relatório final.pdf')).toBe('Relatório final.pdf');
  });

  it('keeps the extension of a long name', () => {
    const name = safeFileName(`${'a'.repeat(300)}.jpeg`);
    expect(name).toHaveLength(150);
    expect(name.endsWith('.jpeg')).toBe(true);
  });
});

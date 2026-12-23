import { afterEach, describe, expect, it, vi } from 'vitest';
import { isBrowserKey, saveWithDesktop, setBadge, windowReady } from './desktopApp';
import { saveFile } from '../utils/saveFile';

const desktop = (answer: unknown, userAgent = 'Mozilla/5.0 (X11; Linux x86_64)') => {
  const invoke = vi.fn(() => Promise.resolve(answer));
  vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke }, navigator: { userAgent } });
  return invoke;
};

afterEach(() => vi.unstubAllGlobals());

const press = (key: string, held: object = {}, inField = false) =>
  isBrowserKey(
    { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...held },
    inField
  );

describe('isBrowserKey', () => {
  it('takes reload, print and find away', () => {
    expect(press('F5')).toBe(true);
    expect(press('r', { ctrlKey: true })).toBe(true);
    expect(press('R', { ctrlKey: true, shiftKey: true })).toBe(true);
    expect(press('p', { metaKey: true })).toBe(true);
  });

  it('leaves typing, copying and the app alone', () => {
    expect(press('r')).toBe(false);
    expect(press('c', { ctrlKey: true })).toBe(false);
    expect(press('v', { ctrlKey: true })).toBe(false);
    expect(press('k', { ctrlKey: true })).toBe(false);
    // AltGr arrives as Ctrl + Alt and writes characters.
    expect(press('s', { ctrlKey: true, altKey: true })).toBe(false);
  });

  it('selects everything only in a field', () => {
    expect(press('a', { ctrlKey: true })).toBe(true);
    expect(press('a', { ctrlKey: true }, true)).toBe(false);
  });
});

describe('saving on the desktop', () => {
  it('hands the bytes and the name to the system', async () => {
    const invoke = desktop(true);
    await expect(saveFile(new Blob(['oi']), 'Relatório.pdf')).resolves.toBe(true);
    expect(invoke).toHaveBeenCalledWith('save_file', new Uint8Array([111, 105]), {
      headers: { 'x-file-name': 'Relat%C3%B3rio.pdf' },
    });
  });

  it('knows a cancelled one', async () => {
    desktop(false);
    await expect(saveWithDesktop(new Blob(['oi']), 'a')).resolves.toBe(false);
  });
});

it('asks nothing of the Android app or a browser', () => {
  const invoke = desktop(true, 'Mozilla/5.0 (Linux; Android 15)');
  windowReady(true);
  setBadge(2);
  expect(invoke).not.toHaveBeenCalled();
  vi.stubGlobal('window', { navigator: { userAgent: '' } });
  expect(() => windowReady()).not.toThrow();
});

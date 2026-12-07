import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type UiModule = typeof import('./ui');

const globals = globalThis as { window?: unknown };
let ui: UiModule;
const bars = {
  navColor: '#123456',
  navLightIcons: false,
  statusColor: '#182c38',
  statusLightIcons: true,
};

const installBridge = () => {
  const postMessage = vi.fn<(message: string) => void>();
  globals.window = { rimpoAndroidUi: { postMessage } };
  return postMessage;
};

beforeEach(async () => {
  vi.resetModules();
  ui = await import('./ui');
});

afterEach(() => {
  delete globals.window;
});

describe('setSystemBars', () => {
  it('posts identical consecutive bars once and again after a change', () => {
    const postMessage = installBridge();

    ui.setSystemBars(bars);
    ui.setSystemBars(bars);
    ui.setSystemBars({ ...bars, navColor: '#ABCDEF' });

    expect(postMessage.mock.calls).toEqual([
      [JSON.stringify({ type: 'bars', ...bars })],
      [JSON.stringify({ type: 'bars', ...bars, navColor: '#ABCDEF' })],
    ]);
  });

  it('posts again when only the icon appearance changes', () => {
    const postMessage = installBridge();

    ui.setSystemBars(bars);
    ui.setSystemBars({ ...bars, statusLightIcons: false });

    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(postMessage).toHaveBeenLastCalledWith(
      JSON.stringify({ type: 'bars', ...bars, statusLightIcons: false })
    );
  });

  it('is a no-op without the bridge', () => {
    globals.window = {};
    expect(() => ui.setSystemBars(bars)).not.toThrow();
  });

  it('is a no-op without a window', () => {
    expect(() => ui.setSystemBars(bars)).not.toThrow();
  });
});

describe('haptic', () => {
  it('posts the haptic kind', () => {
    const postMessage = installBridge();

    ui.haptic('tick');
    ui.haptic('confirm');

    expect(postMessage.mock.calls).toEqual([
      ['{"type":"haptic","kind":"tick"}'],
      ['{"type":"haptic","kind":"confirm"}'],
    ]);
  });

  it('is a no-op without the bridge', () => {
    globals.window = {};
    expect(() => ui.haptic('tick')).not.toThrow();
  });
});

describe('appReady', () => {
  it('posts ready once, so the native splash can hide', () => {
    const postMessage = installBridge();

    ui.appReady();
    ui.appReady();

    expect(postMessage.mock.calls).toEqual([['{"type":"ready"}']]);
  });

  it('is a no-op without the bridge', () => {
    globals.window = {};
    expect(() => ui.appReady()).not.toThrow();
  });
});

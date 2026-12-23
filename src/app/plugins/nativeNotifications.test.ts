import { afterEach, describe, expect, it, vi } from 'vitest';
import { installNativeNotifications, NOTIFICATION_PERMISSION_EVENT } from './nativeNotifications';

const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15';

const appWindow = (invoke?: unknown, userAgent = LINUX) => {
  const target = new EventTarget() as unknown as Window & { Notification?: typeof Notification };
  Object.assign(target, {
    navigator: { userAgent },
    ...(invoke ? { __TAURI_INTERNALS__: { invoke } } : {}),
  });
  return target;
};
const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve);
  });

afterEach(() => vi.restoreAllMocks());

describe('installNativeNotifications', () => {
  it('leaves browsers, Windows and Android with what they have', () => {
    const invoke = vi.fn(async () => 'granted');
    [
      appWindow(),
      appWindow(invoke, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140'),
      appWindow(invoke, 'Mozilla/5.0 (Linux; Android 15) Chrome/140'),
    ].forEach((target) => {
      installNativeNotifications(target);
      expect(target.Notification).toBeUndefined();
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('learns the permission without asking, and asks when told to', async () => {
    const invoke = vi.fn(async (_: string, { ask }: { ask: boolean }) =>
      ask ? 'granted' : 'default'
    );
    const target = appWindow(invoke);
    const heard = vi.fn();
    target.addEventListener(NOTIFICATION_PERMISSION_EVENT, heard);
    installNativeNotifications(target);
    await settle();
    expect(target.Notification?.permission).toBe('default');
    expect(await target.Notification?.requestPermission()).toBe('granted');
    expect(target.Notification?.permission).toBe('granted');
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('calls back for a click only, and replaces the one with the same tag', async () => {
    const answers = [true, true, false];
    const invoke = vi.fn(async (command: string) =>
      command === 'show_notification' ? answers.shift() : 'granted'
    );
    const target = appWindow(invoke);
    installNativeNotifications(target);
    const clicks: string[] = [];
    const show = (title: string, tag?: string) => {
      const one = new target.Notification!(title, { body: 'text', tag });
      one.onclick = () => clicks.push(title);
      return one;
    };
    show('first', 'room');
    show('second', 'room');
    show('other').close();
    await settle();
    expect(clicks).toEqual(['second']);
    const shown = invoke.mock.calls as unknown as [string, { key: number; body?: string }][];
    const keys = shown.filter(([name]) => name === 'show_notification').map(([, args]) => args.key);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(shown.at(-1)).toEqual(['close_notification', { key: keys[2] }]);
  });

  it('says it is denied when the desktop has no service', async () => {
    const target = appWindow(vi.fn(async () => Promise.reject(new Error('unavailable'))));
    installNativeNotifications(target);
    await settle();
    expect(target.Notification?.permission).toBe('denied');
  });
});

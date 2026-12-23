import { describe, expect, it, vi } from 'vitest';
import { openLinksInBrowser } from './nativeLinks';

const page = (native: boolean) => {
  const open = vi.fn(() => null);
  const invoke = vi.fn(() => Promise.resolve());
  const target = {
    open,
    location: { href: 'https://tauri.localhost/home/', origin: 'https://tauri.localhost' },
    ...(native && { __TAURI_INTERNALS__: { invoke } }),
  } as unknown as Window;
  openLinksInBrowser(target);
  return { target, open, invoke };
};

describe('openLinksInBrowser', () => {
  it('hands other sites to the browser in the native apps', () => {
    const { target, open, invoke } = page(true);
    target.open('https://example.org/a?b=c', '_blank');
    expect(invoke).toHaveBeenCalledWith('plugin:opener|open_url', {
      url: 'https://example.org/a?b=c',
    });
    expect(open).not.toHaveBeenCalled();
  });

  it('leaves the app itself, files and other schemes alone', () => {
    const { target, open, invoke } = page(true);
    ['/settings/', 'blob:https://tauri.localhost/1', 'file:///etc/passwd'].forEach((url) =>
      target.open(url)
    );
    expect(open).toHaveBeenCalledTimes(3);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('changes nothing in a browser', () => {
    const { target, open } = page(false);
    expect(target.open).toBe(open);
  });
});

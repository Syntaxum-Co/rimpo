/**
 * In the native apps, `window.open` would load a site inside the app, or do nothing. The
 * opener plugin already takes care of links with `target="_blank"`; this does the same for
 * code. Google, among others, refuses sign-ins outside of the person's browser.
 */
export const openLinksInBrowser = (target: Window): void => {
  const native = target as unknown as {
    __TAURI_INTERNALS__?: { invoke: (command: string, args: object) => Promise<unknown> };
  };
  if (!native.__TAURI_INTERNALS__) return;
  const { invoke } = native.__TAURI_INTERNALS__;
  const open = target.open.bind(target);
  // eslint-disable-next-line no-param-reassign
  target.open = (url, ...rest) => {
    const address = url ? new URL(url, target.location.href) : undefined;
    const elsewhere =
      address &&
      address.origin !== target.location.origin &&
      ['http:', 'https:', 'mailto:'].includes(address.protocol);
    if (!elsewhere) return open(url, ...rest);
    invoke('plugin:opener|open_url', { url: address.href }).catch(() => undefined);
    return null;
  };
};

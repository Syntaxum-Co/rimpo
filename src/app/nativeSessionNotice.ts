import i18n from './i18n';
import { windowReady } from './plugins/desktopApp';

/**
 * What a native app shows before React, while its secure storage is locked or when it will not
 * give the session back. Falling through to the sign-in page would look like a sign-out, and a
 * new sign-in would clash with the encryption keys that are still on the device.
 */

const button = (label: string, primary: boolean, onClick: () => void) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.style.cssText = `font:inherit;padding:12px 20px;border-radius:12px;cursor:pointer;border:1px solid #fff;${
    primary ? 'background:#fff;color:#182C38' : 'background:transparent;color:#fff'
  }`;
  element.addEventListener('click', onClick);
  return element;
};

export const showSessionNotice = async (kind: 'waiting' | 'failed') => {
  const root = document.getElementById('root');
  if (!root) return;

  const notice = document.createElement('main');
  notice.setAttribute('role', 'alert');
  notice.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;text-align:center;background:#182C38;color:#fff;font-family:Inter Variable,system-ui,sans-serif';
  // React replaces the root's content when the session arrives after all.
  root.replaceChildren(notice);
  windowReady();

  await i18n.loadLanguages(i18n.resolvedLanguage ?? i18n.language ?? 'en').catch(() => undefined);
  const text = (key: string) => i18n.t(`SecureSession.${key}`);

  const title = document.createElement('h1');
  title.style.cssText = 'margin:0;font-size:20px';
  title.textContent = text(`${kind}_title`);
  const body = document.createElement('p');
  body.style.cssText = 'margin:0;max-width:420px;line-height:1.5';
  body.textContent = text(`${kind}_body`);
  notice.append(title, body);
  if (kind === 'waiting') return;

  const signIn = button(text('sign_in'), false, () => {
    body.textContent = text('sign_in_warning');
    signIn.replaceWith(
      button(text('sign_in_confirm'), false, async () => {
        const { clearLoginData } = await import('../client/initMatrix');
        await clearLoginData();
      })
    );
  });
  notice.append(
    button(text('retry'), true, () => window.location.reload()),
    signIn
  );
};

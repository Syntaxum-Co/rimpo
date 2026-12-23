/* eslint-disable import/first */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { enableMapSet } from 'immer';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import 'folds/dist/style.css';
import { configClass, varsClass } from 'folds';

enableMapSet();

import './index.css';
import './app/styles/FocusRing.css';
import './app/styles/Typography.css';

import { trimTrailingSlash } from './app/utils/common';
import App from './app/pages/App';

// import i18n (needs to be bundled ;))
import './app/i18n';
import { pushSessionToSW } from './sw-session';
import { getFallbackSession, loadStoredSession } from './app/state/sessions';
import { isNativeApp } from './app/state/nativeSession';
import { installDesktopBehavior } from './app/plugins/desktopApp';
import { openLinksInBrowser } from './app/plugins/nativeLinks';
import { installNativeNotifications } from './app/plugins/nativeNotifications';

document.body.classList.add(configClass, varsClass);
openLinksInBrowser(window);
installDesktopBehavior(window);
installNativeNotifications(window);

const sendSessionToSW = () => {
  const session = getFallbackSession();
  pushSessionToSW(session?.baseUrl, session?.accessToken);
};

// Register Service Worker
if ('serviceWorker' in navigator) {
  const swUrl =
    import.meta.env.MODE === 'production'
      ? `${trimTrailingSlash(import.meta.env.BASE_URL)}/sw.js`
      : `/dev-sw.js?dev-sw`;

  navigator.serviceWorker.register(swUrl).then(sendSessionToSW);
  navigator.serviceWorker.ready.then(sendSessionToSW);

  navigator.serviceWorker.addEventListener('message', (ev) => {
    const { type } = ev.data ?? {};

    if (type === 'requestSession') {
      sendSessionToSW();
    }
  });
}

const mountApp = () => {
  const rootContainer = document.getElementById('root');

  if (rootContainer === null) {
    console.error('Root container element not found!');
    return;
  }

  const root = createRoot(rootContainer);
  root.render(<App />);
};

const startNativeApp = async () => {
  const { showSessionNotice } = await import('./app/nativeSessionNotice');
  // The keychain may be waiting for its owner to unlock it.
  const waiting = setTimeout(() => showSessionNotice('waiting'), 3000);
  try {
    await loadStoredSession();
  } catch {
    clearTimeout(waiting);
    showSessionNotice('failed');
    return;
  }
  clearTimeout(waiting);
  sendSessionToSW();
  mountApp();
};

if (isNativeApp()) startNativeApp();
else mountApp();

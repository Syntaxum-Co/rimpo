import React, { ReactNode, useEffect } from 'react';
import { configClass, varsClass } from 'folds';
import {
  DarkTheme,
  LightTheme,
  ThemeContextProvider,
  ThemeKind,
  useActiveTheme,
  useSystemThemeKind,
} from '../hooks/useTheme';
import { useSetting } from '../state/hooks/settings';
import { settingsAtom } from '../state/settings';
import { windowReady } from '../plugins/desktopApp';

/** Drops the previous theme's body classes. PhoneShell's `phone-ui` class is not ours to drop. */
const clearThemeClasses = () => {
  const stale = Array.from(document.body.classList).filter((name) => name !== 'phone-ui');
  document.body.classList.remove(...stale);
};

export function UnAuthRouteThemeManager() {
  const systemThemeKind = useSystemThemeKind();

  useEffect(() => {
    clearThemeClasses();
    document.body.classList.add(configClass, varsClass);
    if (systemThemeKind === ThemeKind.Dark) {
      document.body.classList.add(...DarkTheme.classNames);
    }
    if (systemThemeKind === ThemeKind.Light) {
      document.body.classList.add(...LightTheme.classNames);
    }
    windowReady();
  }, [systemThemeKind]);

  return null;
}

export function AuthRouteThemeManager({ children }: { children: ReactNode }) {
  const activeTheme = useActiveTheme();
  const [monochromeMode] = useSetting(settingsAtom, 'monochromeMode');
  const [followsSystem] = useSetting(settingsAtom, 'useSystemTheme');

  useEffect(() => {
    clearThemeClasses();
    document.body.classList.add(configClass, varsClass);

    document.body.classList.add(...activeTheme.classNames);

    if (monochromeMode) {
      document.body.style.filter = 'grayscale(1)';
    } else {
      document.body.style.filter = '';
    }
  }, [activeTheme, monochromeMode]);

  useEffect(() => {
    windowReady(followsSystem ? undefined : activeTheme.kind === ThemeKind.Dark);
  }, [activeTheme, followsSystem]);

  return <ThemeContextProvider value={activeTheme}>{children}</ThemeContextProvider>;
}

import { createContext, useContext, useEffect, useRef } from 'react';
import type { IconSrc } from 'folds';

/** The tab root's main action, drawn by `PhoneShell` as the FAB beside the bottom bar. */
export type ShellFab = { icon: IconSrc; label: string; onClick: () => void };

const SetShellFabContext = createContext<(fab: ShellFab | undefined) => void>(() => undefined);

export const ShellFabProvider = SetShellFabContext.Provider;

/**
 * Shows the FAB while the calling screen is mounted. Tabs without a call have none. The click
 * handler may change on every render; only a new icon or label updates the shell.
 */
export const useShellFab = (fab: ShellFab | undefined): void => {
  const setFab = useContext(SetShellFabContext);
  const clickRef = useRef(fab?.onClick);
  clickRef.current = fab?.onClick;
  const icon = fab?.icon;
  const label = fab?.label;

  useEffect(() => {
    if (!icon || !label) return undefined;
    setFab({ icon, label, onClick: () => clickRef.current?.() });
    return () => setFab(undefined);
  }, [setFab, icon, label]);
};

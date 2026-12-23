import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { noPlaceForIconAtom, staysInDock } from '../../../plugins/closedWindow';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';

/** The desktop apps' switch for staying open without a window, and what to say under it. */
export const useRunAfterClosing = () => {
  const { t } = useTranslation();
  const [on, setOn] = useSetting(settingsAtom, 'runAfterClosing');
  const noPlace = useAtomValue(noPlaceForIconAtom);
  let hint = t('Desktop.closed_window.off');
  if (on) hint = t(staysInDock() ? 'Desktop.closed_window.on_dock' : 'Desktop.closed_window.on');
  if (on && noPlace) hint = t('Desktop.closed_window.no_place');
  return { title: t('Desktop.closed_window.title'), hint, on, setOn };
};

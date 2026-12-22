import { useAtom } from 'jotai';
import { settingsAtom } from '../../../state/settings';
import { ThemeChoice, themeChoice, themePalettes, themeSettings } from './options';

/** The theme and its light and dark palettes, as both platforms' Appearance shows them. */
export const useThemeChoice = () => {
  const [settings, setSettings] = useAtom(settingsAtom);
  const choice = themeChoice(settings);
  const palettes = themePalettes(settings);

  return {
    choice,
    palettes,
    setChoice: (next: ThemeChoice) =>
      setSettings({ ...settings, ...themeSettings(next, palettes) }),
    setPalette: (kind: 'light' | 'dark', themeId: string) =>
      setSettings({ ...settings, ...themeSettings(choice, { ...palettes, [kind]: themeId }) }),
  };
};

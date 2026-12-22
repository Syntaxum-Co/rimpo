import { MessageLayout, MessageSpacing } from '../../../state/settings';

/** Translation keys of the display choices, shared by desktop and phone. */
export const SPACING_LABELS: Record<MessageSpacing, string> = {
  '0': 'Pages.settings.spacing_none',
  '100': 'Pages.settings.spacing_tightest',
  '200': 'Pages.settings.spacing_tighter',
  '300': 'Pages.settings.spacing_tight',
  '400': 'Pages.settings.spacing_normal',
  '500': 'Pages.settings.spacing_wide',
};

export const SPACINGS: MessageSpacing[] = ['0', '100', '200', '300', '400', '500'];

export const LAYOUT_LABELS: Record<MessageLayout, string> = {
  [MessageLayout.Modern]: 'Pages.settings.layout_modern',
  [MessageLayout.Compact]: 'Pages.settings.layout_compact',
  [MessageLayout.Bubble]: 'Pages.settings.layout_bubble',
};

const TEXT_SIZES = [80, 90, 100, 110, 125, 150];

/** The text sizes offered, with the current one when an older version saved another. */
export const textSizes = (current: number): number[] =>
  TEXT_SIZES.includes(current) ? TEXT_SIZES : [...TEXT_SIZES, current].sort((a, b) => a - b);

/** The palettes of each theme. Labels are translation keys. */
export const LIGHT_PALETTES = [
  { value: 'light-theme', label: 'Pages.settings.palette_rimpo' },
  { value: 'silver-theme', label: 'Pages.settings.palette_silver' },
];
export const DARK_PALETTES = [
  { value: 'dark-theme', label: 'Pages.settings.palette_rimpo' },
  { value: 'butter-theme', label: 'Pages.settings.palette_butter' },
];

export type ThemeChoice = 'system' | 'light' | 'dark';
export type ThemeSettings = {
  useSystemTheme: boolean;
  themeId?: string;
  lightThemeId?: string;
  darkThemeId?: string;
};

const isDark = (themeId?: string) => DARK_PALETTES.some(({ value }) => value === themeId);

export const themeChoice = ({
  useSystemTheme,
  themeId,
}: Pick<ThemeSettings, 'useSystemTheme' | 'themeId'>): ThemeChoice => {
  if (useSystemTheme) return 'system';
  return isDark(themeId) ? 'dark' : 'light';
};

/** The palette in use for each theme; a fixed theme's own palette wins over the system's. */
export const themePalettes = (settings: ThemeSettings): { light: string; dark: string } => {
  const choice = themeChoice(settings);
  return {
    light: (choice === 'light' && settings.themeId) || settings.lightThemeId || 'light-theme',
    dark: (choice === 'dark' && settings.themeId) || settings.darkThemeId || 'dark-theme',
  };
};

/** What to store for a choice and its palettes. */
export const themeSettings = (
  choice: ThemeChoice,
  { light, dark }: { light: string; dark: string } = { light: 'light-theme', dark: 'dark-theme' }
): Required<ThemeSettings> => ({
  useSystemTheme: choice === 'system',
  themeId: choice === 'dark' ? dark : light,
  lightThemeId: light,
  darkThemeId: dark,
});

/** Translation keys for each choice, shared by the pickers and the phone's list summary. */
export const THEME_LABELS: Record<ThemeChoice, string> = {
  system: 'Phone.settings.theme_system',
  light: 'Phone.settings.theme_light',
  dark: 'Phone.settings.theme_dark',
};
export const THEME_CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];

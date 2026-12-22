import { describe, expect, it, vi } from 'vitest';
import { textSizes, themeChoice, themePalettes, themeSettings } from './options';

// The settings state reads its saved value when it loads.
vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null }));

describe('theme', () => {
  it('follows the system while the system theme is on', () => {
    expect(themeChoice({ useSystemTheme: true, themeId: 'dark-theme' })).toBe('system');
  });

  it('maps each fixed theme to its kind', () => {
    expect(themeChoice({ useSystemTheme: false, themeId: 'dark-theme' })).toBe('dark');
    expect(themeChoice({ useSystemTheme: false, themeId: 'butter-theme' })).toBe('dark');
    expect(themeChoice({ useSystemTheme: false, themeId: 'silver-theme' })).toBe('light');
    expect(themeChoice({ useSystemTheme: false, themeId: undefined })).toBe('light');
  });

  it('reads the palettes older versions saved', () => {
    expect(themePalettes({ useSystemTheme: true })).toEqual({
      light: 'light-theme',
      dark: 'dark-theme',
    });
    expect(
      themePalettes({ useSystemTheme: true, themeId: 'dark-theme', darkThemeId: 'butter-theme' })
    ).toEqual({ light: 'light-theme', dark: 'butter-theme' });
    expect(
      themePalettes({ useSystemTheme: false, themeId: 'butter-theme', darkThemeId: 'dark-theme' })
    ).toEqual({ light: 'light-theme', dark: 'butter-theme' });
  });

  it('keeps the chosen palettes when the theme changes', () => {
    const palettes = { light: 'silver-theme', dark: 'butter-theme' };
    expect(themeSettings('dark', palettes)).toEqual({
      useSystemTheme: false,
      themeId: 'butter-theme',
      lightThemeId: 'silver-theme',
      darkThemeId: 'butter-theme',
    });
    expect(themePalettes(themeSettings('light', palettes))).toEqual(palettes);
    expect(themeSettings('system').useSystemTheme).toBe(true);
  });
});

describe('text sizes', () => {
  it('keeps a size saved before the list existed', () => {
    expect(textSizes(100)).toEqual([80, 90, 100, 110, 125, 150]);
    expect(textSizes(75)[0]).toBe(75);
    expect(textSizes(115)).toEqual([80, 90, 100, 110, 115, 125, 150]);
  });
});

import { createTheme, globalStyle } from '@vanilla-extract/css';
import { config } from 'folds';

export const onLightFontWeight = createTheme(config.fontWeight, {
  W100: '100',
  W200: '200',
  W300: '300',
  W400: '400',
  W500: '500',
  W600: '600',
  W700: '700',
  W800: '800',
  W900: '900',
});

export const onDarkFontWeight = createTheme(config.fontWeight, {
  W100: '100',
  W200: '200',
  W300: '300',
  W400: '400',
  W500: '500',
  W600: '600',
  W700: '700',
  W800: '800',
  W900: '900',
});

// Hints in empty fields: quieter than what is typed, still 4.5:1 on both themes. folds' own
// value falls under it (docs/design/ux-guide.md, Reading).
globalStyle(':root body', { vars: { [config.opacity.Placeholder]: '0.72' } });

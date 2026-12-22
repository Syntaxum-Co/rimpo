import { createTheme, style } from '@vanilla-extract/css';
import { color } from 'folds';
import {
  authThemeData,
  darkBaseThemeData,
  darkThemeData,
  lightThemeData,
  silverThemeData,
  workspaceNavThemeData,
} from './themePalettes';

export { rimpoAccent, rimpoSidebar } from './themePalettes';

export const silverTheme = createTheme(color, silverThemeData);

export const lightTheme = createTheme(color, lightThemeData);

export const darkTheme = createTheme(color, darkThemeData);

// Sign-in screens are always dark: the card sits on the animated petrol grid in
// both the light and the dark theme.
export const authTheme = createTheme(color, authThemeData);

// The workspace navigation is dark in both themes, so names and avatars on it take the dark
// theme's user colors (the same values as `.dark-theme` in `src/index.css`).
export const workspaceNavTheme = style([
  createTheme(color, workspaceNavThemeData),
  {
    vars: {
      '--mx-uc-1': 'hsl(166, 45%, 61%)',
      '--mx-uc-2': 'hsl(208, 60%, 72%)',
      '--mx-uc-3': 'hsl(230, 55%, 76%)',
      '--mx-uc-4': 'hsl(292, 38%, 74%)',
      '--mx-uc-5': 'hsl(12, 70%, 72%)',
      '--mx-uc-6': 'hsl(38, 65%, 62%)',
      '--mx-uc-7': 'hsl(342, 55%, 74%)',
      '--mx-uc-8': 'hsl(190, 50%, 64%)',
    },
  },
]);

export const butterTheme = createTheme(color, {
  ...darkBaseThemeData,
  Background: {
    Container: '#1A1916',
    ContainerHover: '#262621',
    ContainerActive: '#33322C',
    ContainerLine: '#403F38',
    OnContainer: '#FFFBDE',
  },

  Surface: {
    Container: '#262621',
    ContainerHover: '#33322C',
    ContainerActive: '#403F38',
    ContainerLine: '#4D4B43',
    OnContainer: '#FFFBDE',
  },

  SurfaceVariant: {
    Container: '#33322C',
    ContainerHover: '#403F38',
    ContainerActive: '#4D4B43',
    ContainerLine: '#59584E',
    OnContainer: '#FFFBDE',
  },

  Secondary: {
    Main: '#FFFBDE',
    MainHover: '#E5E2C8',
    MainActive: '#D9D5BD',
    MainLine: '#CCC9B2',
    OnMain: '#1A1916',
    Container: '#403F38',
    ContainerHover: '#4D4B43',
    ContainerActive: '#59584E',
    ContainerLine: '#666459',
    OnContainer: '#F2EED3',
  },
});

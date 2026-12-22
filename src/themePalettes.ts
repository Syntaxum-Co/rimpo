/**
 * The palettes behind the themes in `colors.css.ts`, as plain data so they can be unit tested.
 */

export const silverThemeData = {
  Background: {
    Container: '#DEDEDE',
    ContainerHover: '#D3D3D3',
    ContainerActive: '#C7C7C7',
    ContainerLine: '#BBBBBB',
    OnContainer: '#000000',
  },

  Surface: {
    Container: '#EAEAEA',
    ContainerHover: '#DEDEDE',
    ContainerActive: '#D3D3D3',
    ContainerLine: '#C7C7C7',
    OnContainer: '#000000',
  },

  SurfaceVariant: {
    Container: '#DEDEDE',
    ContainerHover: '#D3D3D3',
    ContainerActive: '#C7C7C7',
    ContainerLine: '#BBBBBB',
    OnContainer: '#000000',
  },

  Primary: {
    Main: '#1245A8',
    MainHover: '#103E97',
    MainActive: '#0F3B8F',
    MainLine: '#0E3786',
    OnMain: '#FFFFFF',
    Container: '#C4D0E9',
    ContainerHover: '#B8C7E5',
    ContainerActive: '#ACBEE1',
    ContainerLine: '#A0B5DC',
    OnContainer: '#0D3076',
  },

  Secondary: {
    Main: '#000000',
    MainHover: '#171717',
    MainActive: '#232323',
    MainLine: '#2F2F2F',
    OnMain: '#EAEAEA',
    Container: '#C7C7C7',
    ContainerHover: '#BBBBBB',
    ContainerActive: '#AFAFAF',
    ContainerLine: '#A4A4A4',
    OnContainer: '#0C0C0C',
  },

  Success: {
    Main: '#017343',
    MainHover: '#01683C',
    MainActive: '#016239',
    MainLine: '#015C36',
    OnMain: '#FFFFFF',
    Container: '#BFDCD0',
    ContainerHover: '#B3D5C7',
    ContainerActive: '#A6CEBD',
    ContainerLine: '#99C7B4',
    OnContainer: '#01512F',
  },

  Warning: {
    Main: '#864300',
    MainHover: '#793C00',
    MainActive: '#723900',
    MainLine: '#6B3600',
    OnMain: '#FFFFFF',
    Container: '#E1D0BF',
    ContainerHover: '#DBC7B2',
    ContainerActive: '#D5BDA6',
    ContainerLine: '#CFB499',
    OnContainer: '#5E2F00',
  },

  Critical: {
    Main: '#9D0F0F',
    MainHover: '#8D0E0E',
    MainActive: '#850D0D',
    MainLine: '#7E0C0C',
    OnMain: '#FFFFFF',
    Container: '#E7C3C3',
    ContainerHover: '#E2B7B7',
    ContainerActive: '#DDABAB',
    ContainerLine: '#D89F9F',
    OnContainer: '#6E0B0B',
  },

  Other: {
    FocusRing: 'rgba(0 0 0 / 50%)',
    Shadow: 'rgba(0 0 0 / 20%)',
    Overlay: 'rgba(0 0 0 / 50%)',
  },
};

export const darkBaseThemeData = {
  Background: {
    Container: '#1A1A1A',
    ContainerHover: '#262626',
    ContainerActive: '#333333',
    ContainerLine: '#404040',
    OnContainer: '#F2F2F2',
  },

  Surface: {
    Container: '#262626',
    ContainerHover: '#333333',
    ContainerActive: '#404040',
    ContainerLine: '#4D4D4D',
    OnContainer: '#F2F2F2',
  },

  SurfaceVariant: {
    Container: '#333333',
    ContainerHover: '#404040',
    ContainerActive: '#4D4D4D',
    ContainerLine: '#595959',
    OnContainer: '#F2F2F2',
  },

  Primary: {
    Main: '#BDB6EC',
    MainHover: '#B2AAE9',
    MainActive: '#ADA3E8',
    MainLine: '#A79DE6',
    OnMain: '#2C2843',
    Container: '#413C65',
    ContainerHover: '#494370',
    ContainerActive: '#50497B',
    ContainerLine: '#575086',
    OnContainer: '#E3E1F7',
  },

  Secondary: {
    Main: '#FFFFFF',
    MainHover: '#E5E5E5',
    MainActive: '#D9D9D9',
    MainLine: '#CCCCCC',
    OnMain: '#1A1A1A',
    Container: '#404040',
    ContainerHover: '#4D4D4D',
    ContainerActive: '#595959',
    ContainerLine: '#666666',
    OnContainer: '#F2F2F2',
  },

  Success: {
    Main: '#85E0BA',
    MainHover: '#70DBAF',
    MainActive: '#66D9A9',
    MainLine: '#5CD6A3',
    OnMain: '#0F3D2A',
    Container: '#175C3F',
    ContainerHover: '#1A6646',
    ContainerActive: '#1C704D',
    ContainerLine: '#1F7A54',
    OnContainer: '#CCF2E2',
  },

  Warning: {
    Main: '#E3BA91',
    MainHover: '#DFAF7E',
    MainActive: '#DDA975',
    MainLine: '#DAA36C',
    OnMain: '#3F2A15',
    Container: '#5E3F20',
    ContainerHover: '#694624',
    ContainerActive: '#734D27',
    ContainerLine: '#7D542B',
    OnContainer: '#F3E2D1',
  },

  Critical: {
    Main: '#E69D9D',
    MainHover: '#E28D8D',
    MainActive: '#E08585',
    MainLine: '#DE7D7D',
    OnMain: '#401C1C',
    Container: '#602929',
    ContainerHover: '#6B2E2E',
    ContainerActive: '#763333',
    ContainerLine: '#803737',
    OnContainer: '#F5D6D6',
  },

  Other: {
    FocusRing: 'rgba(255, 255, 255, 0.5)',
    Shadow: 'rgba(0, 0, 0, 1)',
    Overlay: 'rgba(0, 0, 0, 0.8)',
  },
};

export const rimpoSidebar = '#182C38';

// Coral is the complement of the petrol and mint brand. Use it sparingly, only
// for things that need attention: mentions and highlighted unread counts.
export const rimpoAccent = {
  Main: '#E9765A',
  OnMain: '#3A1206',
};

// Primary, Secondary and Success come from the brand (petrol and mint), so a secondary button,
// a count or a "done" mark never falls back to the neutral grey, black or white of Cinny's
// base themes. `src/themePalettes.test.ts` keeps every text pairing at 4.5:1 or more.
const rimpoLightPrimary = {
  Main: '#287D67',
  MainHover: '#226D59',
  MainActive: '#1C5E4C',
  MainLine: '#1C5E4C',
  OnMain: '#FFFFFF',
  Container: '#DDEFE8',
  ContainerHover: '#D1E9DF',
  ContainerActive: '#BFE1D4',
  ContainerLine: '#A4CABB',
  OnContainer: '#184E40',
};

export const lightThemeData = {
  ...silverThemeData,
  Background: {
    Container: '#F3F6F5',
    ContainerHover: '#EAF0EE',
    ContainerActive: '#DDE9E5',
    ContainerLine: '#E1E8E6',
    OnContainer: '#192D38',
  },
  Surface: {
    Container: '#FFFFFF',
    ContainerHover: '#F3F6F5',
    ContainerActive: '#EAF0EE',
    ContainerLine: '#E1E8E6',
    OnContainer: '#192D38',
  },
  SurfaceVariant: {
    Container: '#F3F6F5',
    ContainerHover: '#EAF0EE',
    ContainerActive: '#DDE9E5',
    ContainerLine: '#E1E8E6',
    OnContainer: '#192D38',
  },
  Primary: rimpoLightPrimary,
  Secondary: {
    Main: '#36515C',
    MainHover: '#2B4350',
    MainActive: '#203642',
    MainLine: '#203642',
    OnMain: '#FFFFFF',
    Container: '#E4EEEB',
    ContainerHover: '#D8E6E1',
    ContainerActive: '#CADCD6',
    ContainerLine: '#BDD1CA',
    OnContainer: '#203642',
  },
  Success: rimpoLightPrimary,
  Warning: { ...silverThemeData.Warning, Main: '#92621C' },
  Critical: { ...silverThemeData.Critical, Main: '#B54747' },
  Other: {
    FocusRing: '#287D67',
    Shadow: 'rgba(24, 44, 56, 0.12)',
    Overlay: 'rgba(24, 44, 56, 0.52)',
  },
};

const rimpoDarkSurface = {
  Container: '#203642',
  ContainerHover: '#2B4350',
  ContainerActive: '#36515C',
  ContainerLine: '#36515C',
  OnContainer: '#F4F8F6',
};

// Content areas are deep petrol tones from the same family as the workspace
// navigation, so the sidebar and the conversation read as one app in dark mode.
const rimpoDarkContent = {
  Background: {
    Container: '#0E171C',
    ContainerHover: '#142128',
    ContainerActive: '#1A2A33',
    ContainerLine: '#22343E',
    OnContainer: '#E8EFEC',
  },
  Surface: {
    Container: '#121F27',
    ContainerHover: '#182831',
    ContainerActive: '#1F313B',
    ContainerLine: '#263A45',
    OnContainer: '#E8EFEC',
  },
  SurfaceVariant: {
    Container: '#182831',
    ContainerHover: '#1F313B',
    ContainerActive: '#263A45',
    ContainerLine: '#2F4550',
    OnContainer: '#E8EFEC',
  },
};

const rimpoDarkPrimary = {
  Main: '#8AD3B8',
  MainHover: '#A0DEC7',
  MainActive: '#B6E8D6',
  MainLine: '#8AD3B8',
  OnMain: rimpoSidebar,
  Container: '#264A45',
  ContainerHover: '#2D554F',
  ContainerActive: '#365F58',
  ContainerLine: '#436A62',
  OnContainer: '#AFE5D0',
};

export const darkThemeData = {
  ...darkBaseThemeData,
  ...rimpoDarkContent,
  Primary: rimpoDarkPrimary,
  Secondary: {
    Main: '#B9CFCD',
    MainHover: '#C8DAD8',
    MainActive: '#D7E5E3',
    MainLine: '#B9CFCD',
    OnMain: rimpoSidebar,
    Container: '#243B46',
    ContainerHover: '#2D4753',
    ContainerActive: '#375360',
    ContainerLine: '#40606D',
    OnContainer: '#E1ECE9',
  },
  Success: rimpoDarkPrimary,
  Warning: { ...darkBaseThemeData.Warning, Main: '#F5C87C' },
  Critical: { ...darkBaseThemeData.Critical, Main: '#F2A4A4' },
  Other: {
    FocusRing: '#8AD3B8',
    Shadow: 'rgba(0, 0, 0, 0.32)',
    Overlay: 'rgba(0, 0, 0, 0.65)',
  },
};

// Sign-in screens are always dark: the card sits on the animated petrol grid in
// both the light and the dark theme.
export const authThemeData = {
  ...darkThemeData,
  Background: {
    Container: '#121F27',
    ContainerHover: '#182831',
    ContainerActive: '#1F313B',
    ContainerLine: '#263A45',
    OnContainer: '#E8EFEC',
  },
  Surface: {
    Container: '#121F27',
    ContainerHover: '#182831',
    ContainerActive: '#1F313B',
    ContainerLine: '#22343E',
    OnContainer: '#E8EFEC',
  },
  SurfaceVariant: {
    Container: '#121F27',
    ContainerHover: '#182831',
    ContainerActive: '#1F313B',
    ContainerLine: '#2F4550',
    OnContainer: '#E8EFEC',
  },
  Critical: { ...darkThemeData.Critical, Main: '#F2A4A4', MainLine: '#B55A5A' },
};

export const workspaceNavThemeData = {
  ...darkThemeData,
  Background: { ...rimpoDarkSurface, Container: rimpoSidebar },
  Surface: rimpoDarkSurface,
  SurfaceVariant: rimpoDarkSurface,
  Secondary: {
    ...darkThemeData.Secondary,
    Container: '#2B4350',
    ContainerHover: '#36515C',
    ContainerActive: '#41606C',
    ContainerLine: '#4A6874',
  },
};

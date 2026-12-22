import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

/*
 * What shows before the app does: loading, or a plain-words problem with a way forward. The
 * same screen on desktop and phones, on the app's own background.
 */

export const SplashScreen = style({
  minHeight: '100%',
  flexGrow: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: `calc(${config.space.S500} + var(--phone-top, 0px)) ${config.space.S500} calc(${config.space.S500} + var(--phone-bottom, 0px))`,
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

export const Content = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  maxWidth: toRem(360),
  textAlign: 'center',
});

export const AppTile = style({
  width: toRem(64),
  height: toRem(64),
  borderRadius: toRem(18),
});

/** The spinner and its label, quiet under the tile. */
export const Status = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  // Holds its line while the translations load, so the tile does not jump.
  minHeight: toRem(24),
  marginTop: toRem(24),
  fontSize: toRem(15),
  lineHeight: toRem(22),
  opacity: 0.8,
});

export const Title = style({
  margin: `${toRem(24)} 0 0`,
  fontSize: toRem(20),
  lineHeight: toRem(26),
  fontWeight: 600,
  textWrap: 'balance',
});

export const Description = style({
  margin: `${toRem(8)} 0 0`,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  opacity: 0.8,
  textWrap: 'pretty',
});

export const Actions = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  width: '100%',
  maxWidth: toRem(280),
  marginTop: toRem(24),
});

/** 48 px tall: a full touch target. On phones it takes the phone's pill shape. */
export const Action = style({
  minHeight: toRem(48),
  '@media': { '(max-width: 750px)': { borderRadius: toRem(26) } },
});

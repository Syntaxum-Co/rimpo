import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { listRowSubtitle, phoneMuted, rippleHost } from '../chrome/chrome.css';

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
} as const;

const ellipsis = {
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

/* Profile header: the avatar, the name and the Matrix ID; it opens Account */

export const profile = style([
  rippleHost,
  {
    ...resetButton,
    display: 'flex',
    alignItems: 'center',
    gap: toRem(16),
    width: '100%',
    minHeight: toRem(96),
    padding: `${toRem(16)} ${toRem(16)} ${toRem(16)} ${toRem(20)}`,
    textAlign: 'left',
  },
]);

export const profileText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(2),
});

export const profileName = style({
  ...ellipsis,
  fontSize: toRem(20),
  lineHeight: toRem(26),
  fontWeight: 650,
  letterSpacing: '-0.01em',
});

export const profileId = style({
  ...ellipsis,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** The same chevron as the shared form rows. */
export { chevron } from '../chrome/forms.css';

/* Rows: a 40 dp icon slot, the title and its summary */

export const rowIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(40),
  height: toRem(40),
  color: phoneMuted,
});

export const rowIconCritical = style([rowIcon, { color: color.Critical.Main }]);

export const critical = style({ color: color.Critical.Main });

/** A summary carrying a warning: the warning color on text and icon only. */
export const rowWarning = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  maxWidth: '100%',
  color: color.Warning.Main,
});

/** A summary carrying a good state: a mint check beside muted text. */
export const rowGood = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  maxWidth: '100%',
});

export const rowGoodIcon = style({ display: 'flex', color: color.Primary.Main });

// The row subtitle is dimmed; a warning keeps its full color.
globalStyle(`${listRowSubtitle}:has(${rowWarning})`, { opacity: 1 });

export const statusText = style({ ...ellipsis, minWidth: 0 });

/* This device: one calm row, with Verify beside it when needed */

export const deviceRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  minHeight: toRem(72),
  padding: `${toRem(8)} ${toRem(16)}`,
});

export const deviceText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const deviceName = style({
  ...ellipsis,
  fontSize: toRem(16),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const deviceStatus = style({
  ...ellipsis,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** A tonal 40 dp action with a 48 dp touch target ("Verify", "Set up"). */
export const tonalButton = style([
  rippleHost,
  {
    ...resetButton,
    position: 'relative',
    flexShrink: 0,
    // A 40 dp pill in a 48 dp tap target: the transparent borders take taps, and the fill
    // and the ripple (clipped by rippleHost's overflow) stay inside them.
    height: toRem(48),
    padding: `0 ${toRem(18)}`,
    border: `${toRem(4)} solid transparent`,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    backgroundClip: 'padding-box',
    // 16 dp tall corners outside, so the visible 40 dp pill keeps 12 dp corners.
    borderRadius: `${toRem(12)} / ${toRem(16)}`,
    backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 16%, transparent)`,
    color: color.Primary.OnContainer,
    fontSize: toRem(14.5),
    fontWeight: 650,
  },
]);

/* Account: the photo on top */

export const hero = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(24)} ${toRem(16)} ${toRem(12)}`,
});

export const textAction = style([
  rippleHost,
  {
    ...resetButton,
    minHeight: toRem(48),
    padding: `0 ${toRem(16)}`,
    borderRadius: toRem(24),
    color: color.Primary.OnContainer,
    fontSize: toRem(14.5),
    fontWeight: 650,
    selectors: {
      ...resetButton.selectors,
      '&[aria-disabled="true"]': { opacity: 0.5 },
    },
  },
]);

export const heroNote = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
  textAlign: 'center',
});

/* About: the app tile, the name and the version */

export const aboutHero = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  padding: `${toRem(24)} ${toRem(20)} ${toRem(20)}`,
});

export const appTile = style({
  width: toRem(64),
  height: toRem(64),
  flexShrink: 0,
  borderRadius: toRem(18),
});

export const aboutName = style({
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  letterSpacing: '-0.01em',
});

export const aboutText = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** Sheet details (session ID, last active): label over value, selectable. */
export const details = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  margin: 0,
  padding: `0 ${toRem(16)} ${toRem(12)}`,
});

export const detailLabel = style({
  fontSize: toRem(12.5),
  lineHeight: toRem(17),
  color: phoneMuted,
});

export const detailValue = style({
  margin: 0,
  fontSize: toRem(14.5),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  userSelect: 'text',
});

/** The backup's restore progress, under its row. */
export const progress = style({
  display: 'block',
  width: '100%',
  height: toRem(4),
  margin: `0 0 ${toRem(4)}`,
  accentColor: color.Primary.Main,
});

/** The photo upload's progress, under "Change photo". Indeterminate until the first byte counts. */
export const photoProgress = style([
  progress,
  {
    width: toRem(160),
    margin: 0,
  },
]);

import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { rimpoAccent } from '../../../colors.css';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';
import {
  phoneMuted,
  phoneRaised,
  phoneSelectedBg,
  phoneSelectedOn,
} from '../../styles/phoneTokens.css';

/*
 * The Activity list, shared by the phone tab and the desktop panel. `touch` on the root gives
 * its controls 48 dp targets and phone type sizes; everything else is the same.
 */

const ellipsis = {
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

const softColors = {
  '@media': {
    [MOTION_OK]: {
      transition: `background-color ${duration.Fast} ${easing.Standard}, color ${duration.Fast} ${easing.Standard}, opacity ${duration.Fast} ${easing.Standard}`,
    },
  },
} as const;

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
  ...softColors,
  selectors: { '&:focus-visible': focusRing },
} as const;

export const touch = style({});

export const root = style({
  position: 'relative',
  flexGrow: 1,
  minHeight: 0,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

/* Filters, with "Mark all as read" at the end */

export const toolbar = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minHeight: toRem(32),
  padding: `${toRem(4)} ${toRem(12)} ${toRem(8)}`,
  selectors: {
    [`${touch} &`]: { gap: toRem(8), minHeight: toRem(48), padding: `${toRem(4)} ${toRem(16)} 0` },
  },
});

export const filters = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  gap: 'inherit',
  overflowX: 'auto',
  scrollbarWidth: 'none',
  // Room for the chips' 48 dp targets, which this scroller would clip.
  selectors: { [`${touch} &`]: { paddingBlock: toRem(7) } },
});

export const filter = style({
  ...resetButton,
  position: 'relative',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  height: toRem(28),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(999),
  backgroundColor: color.Background.ContainerHover,
  color: color.Background.OnContainer,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 550,
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover': { backgroundColor: color.Background.ContainerActive },
    '&[aria-pressed="true"]': { backgroundColor: phoneSelectedBg, color: phoneSelectedOn },
    ...resetButton.selectors,
    [`${touch} &::after`]: { content: '""', position: 'absolute', inset: `${toRem(-7)} 0` },
    [`${touch} &`]: {
      height: toRem(34),
      padding: `0 ${toRem(14)}`,
      borderRadius: toRem(17),
      backgroundColor: phoneRaised,
      color: color.Background.OnContainer,
      fontSize: toRem(13.5),
      cursor: 'default',
    },
    [`${touch} &[aria-pressed="true"]`]: {
      backgroundColor: phoneSelectedBg,
      color: phoneSelectedOn,
    },
  },
});

export const count = style({
  minWidth: toRem(18),
  boxSizing: 'border-box',
  padding: `${toRem(1)} ${toRem(5)}`,
  borderRadius: toRem(9),
  backgroundColor: rimpoAccent.Main,
  color: rimpoAccent.OnMain,
  fontSize: toRem(11),
  lineHeight: toRem(16),
  fontWeight: 700,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
});

export const markAll = style({
  ...resetButton,
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(32),
  height: toRem(32),
  padding: 0,
  borderRadius: toRem(8),
  color: color.Primary.Main,
  selectors: {
    '&:hover': { backgroundColor: phoneRaised },
    ...resetButton.selectors,
    '&[aria-disabled="true"]': { opacity: 0.5 },
    [`${touch} &`]: { width: toRem(48), height: toRem(48), marginRight: toRem(-12) },
  },
});

/* List */

export const list = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: `0 ${toRem(8)} ${toRem(24)}`,
  selectors: { [`${touch} &`]: { padding: `0 0 var(--activity-end, 0px)` } },
});

export const section = style({
  margin: 0,
  padding: `${toRem(12)} ${toRem(8)} ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  color: phoneMuted,
  selectors: { [`${touch} &`]: { padding: `${toRem(14)} ${toRem(16)} ${toRem(4)}` } },
});

export const clear = style({
  margin: 0,
  padding: `${toRem(4)} ${toRem(8)} ${toRem(12)}`,
  fontSize: toRem(13),
  lineHeight: toRem(20),
  color: phoneMuted,
  selectors: {
    [`${touch} &`]: { padding: `${toRem(4)} ${toRem(16)} ${toRem(12)}`, fontSize: toRem(14) },
  },
});

/* Row: a quiet line of context, then the person and what they said beside their picture */

export const row = style({
  position: 'relative',
  borderRadius: toRem(10),
  selectors: {
    '&:has([aria-current])': { backgroundColor: phoneSelectedBg },
    [`${touch} &`]: { borderRadius: 0 },
  },
});

export const rowMain = style({
  boxSizing: 'border-box',
  position: 'relative',
  width: '100%',
  display: 'grid',
  gridTemplateColumns: `${toRem(36)} minmax(0, 1fr)`,
  columnGap: toRem(10),
  rowGap: toRem(6),
  padding: `${toRem(9)} ${toRem(8)} ${toRem(10)}`,
  border: 'none',
  borderRadius: 'inherit',
  background: 'none',
  font: 'inherit',
  textAlign: 'start',
  color: color.Background.OnContainer,
  selectors: {
    'button&': { cursor: 'pointer' },
    'button&:hover:not([aria-current])': { backgroundColor: phoneRaised },
    'button&:focus-visible': focusRing,
    [`${touch} &`]: {
      gridTemplateColumns: `${toRem(40)} minmax(0, 1fr)`,
      columnGap: toRem(12),
      padding: `${toRem(12)} ${toRem(16)}`,
    },
    [`${touch} button&:hover:not([aria-current])`]: { backgroundColor: 'transparent' },
    [`${touch} button&:active`]: { backgroundColor: phoneRaised },
  },
});

export const context = style({
  gridColumn: '1 / -1',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minWidth: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  color: phoneMuted,
  selectors: { [`${touch} &`]: { fontSize: toRem(12.5) } },
});

export const contextIcon = style({
  display: 'flex',
  flexShrink: 0,
  width: toRem(13),
  height: toRem(13),
});

export const contextText = style({ ...ellipsis, flexGrow: 1, minWidth: 0 });

export const time = style({
  flexShrink: 0,
  fontVariantNumeric: 'tabular-nums',
});

/** "Tomorrow, 9:00": the words come in lower case, as inside a sentence. */
export const when = style([
  time,
  { selectors: { '&::first-letter': { textTransform: 'uppercase' } } },
]);

/** Stands where the picture would be when nobody can be named. */
export const noAvatar = style({ backgroundColor: phoneRaised, color: phoneMuted });

export const avatar = style({
  width: toRem(36),
  height: toRem(36),
  borderRadius: '50%',
  selectors: { [`${touch} &`]: { width: toRem(40), height: toRem(40) } },
});

export const body = style({
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const personLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minWidth: 0,
});

export const person = style({
  ...ellipsis,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 500,
  selectors: { [`${touch} &`]: { fontSize: toRem(15.5), lineHeight: toRem(21) } },
});

export const personUnread = style({ fontWeight: 700 });

export const agent = style({
  flexShrink: 0,
  padding: `0 ${toRem(5)}`,
  borderRadius: toRem(4),
  border: `1px solid ${color.Background.ContainerLine}`,
  fontSize: toRem(11),
  lineHeight: toRem(15),
  color: phoneMuted,
});

export const dot = style({
  flexShrink: 0,
  width: toRem(8),
  height: toRem(8),
  marginLeft: toRem(2),
  borderRadius: '50%',
  backgroundColor: color.Primary.Main,
});

/** Coral only where someone waits for you. */
export const dotAttention = style({ backgroundColor: rimpoAccent.Main });

export const text = style({
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  fontSize: toRem(13.5),
  lineHeight: toRem(19),
  color: phoneMuted,
  selectors: { [`${touch} &`]: { fontSize: toRem(14.5), lineHeight: toRem(20) } },
});

export const textUnread = style({ color: color.Background.OnContainer });

export const roomName = style({ fontWeight: 600, color: color.Background.OnContainer });

/** Settles a row without opening it. It sits over the row, beside the text. */
export const rowAction = style({
  ...resetButton,
  position: 'absolute',
  right: toRem(6),
  bottom: toRem(8),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(32),
  height: toRem(32),
  padding: 0,
  borderRadius: toRem(8),
  color: phoneMuted,
  opacity: 0,
  selectors: {
    ...resetButton.selectors,
    [`${row}:hover &, ${row}:focus-within &`]: { opacity: 1 },
    '&:hover': { backgroundColor: color.Background.ContainerActive, color: color.Primary.Main },
    '&[aria-disabled="true"]': { opacity: 0.4 },
    // Touch has no hover to reveal it.
    [`${touch} &`]: {
      right: toRem(4),
      bottom: toRem(10),
      width: toRem(48),
      height: toRem(48),
      borderRadius: '50%',
      opacity: 1,
    },
  },
  '@media': {
    ...softColors['@media'],
    '(hover: none)': { opacity: 1 },
  },
});

export const rowWithAction = style({});
globalStyle(`${rowWithAction} ${text}`, { paddingRight: toRem(30) });

/* Invites: the answer, under the text */

export const answer = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  padding: `0 ${toRem(8)} ${toRem(12)} ${toRem(54)}`,
  selectors: {
    '&:empty': { display: 'none' },
    [`${touch} &`]: { padding: `0 ${toRem(16)} ${toRem(14)} ${toRem(68)}` },
  },
});

export const note = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(6),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
});

export const noteIcon = style({
  display: 'flex',
  flexShrink: 0,
  marginTop: toRem(1),
  color: color.Warning.Main,
});

export const actions = style({ display: 'flex', flexWrap: 'wrap', gap: toRem(8) });

const button = style({
  ...resetButton,
  position: 'relative',
  height: toRem(32),
  padding: `0 ${toRem(14)}`,
  borderRadius: toRem(8),
  fontSize: toRem(13),
  fontWeight: 600,
  textAlign: 'center',
  selectors: {
    '&:focus-visible': { ...focusRing, outlineOffset: toRem(2) },
    '&[aria-disabled="true"]': { opacity: 0.6 },
    [`${touch} &`]: {
      height: toRem(40),
      minWidth: toRem(88),
      padding: `0 ${toRem(16)}`,
      borderRadius: toRem(12),
      fontSize: toRem(14),
    },
    // A 48 dp touch target around the 40 dp button.
    [`${touch} &::after`]: { content: '""', position: 'absolute', inset: `${toRem(-4)} 0` },
  },
});

export const mainButton = style([
  button,
  {
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    selectors: { '&:hover': { backgroundColor: color.Primary.MainHover } },
  },
]);

export const quietButton = style([
  button,
  {
    backgroundColor: phoneSelectedBg,
    color: phoneSelectedOn,
    selectors: {
      '&:hover': {
        backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 24%, transparent)`,
      },
    },
  },
]);

export const criticalButton = style([
  button,
  {
    backgroundColor: color.Critical.Main,
    color: color.Critical.OnMain,
    selectors: { '&:hover': { backgroundColor: color.Critical.MainHover } },
  },
]);

export const ask = style({ display: 'flex', flexDirection: 'column', gap: toRem(6) });

export const askTitle = style({ fontSize: toRem(13.5), lineHeight: toRem(19), fontWeight: 600 });

export const error = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Critical.Main,
});

export const outcome = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minHeight: toRem(32),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneSelectedOn,
});

export const outcomeText = style({ ...ellipsis, flexGrow: 1, minWidth: 0 });

/* "Possible spam (N)": one collapsed row after the invites */

export const spamRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  width: '100%',
  minHeight: toRem(36),
  padding: `0 ${toRem(8)}`,
  borderRadius: toRem(8),
  textAlign: 'start',
  fontSize: toRem(13),
  fontWeight: 550,
  color: phoneMuted,
  selectors: {
    '&:hover': { backgroundColor: phoneRaised },
    ...resetButton.selectors,
    [`${touch} &`]: { minHeight: toRem(56), padding: `0 ${toRem(16)}`, fontSize: toRem(14) },
  },
});

export const spamLabel = style({ ...ellipsis, flexGrow: 1, minWidth: 0 });

/* "New mentions", over the top of a list that was scrolled down */

export const newDock = style({
  position: 'sticky',
  top: toRem(6),
  zIndex: 1,
  height: 0,
  display: 'flex',
  justifyContent: 'center',
  overflow: 'visible',
});

export const newButton = style([
  mainButton,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(6),
    boxShadow: `0 ${toRem(4)} ${toRem(14)} ${color.Other.Shadow}`,
  },
]);

/* Desktop: the list panel, and what is read beside it */

export const panel = style({
  flexShrink: 0,
  width: toRem(372),
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
  borderRight: `1px solid ${color.Background.ContainerLine}`,
  '@media': { 'screen and (max-width: 1100px)': { width: toRem(312) } },
});

/** On petrol, fills and the selected row take their color from it, not from the page. */
export const panelOnPetrol = style({
  vars: {
    [phoneRaised]: color.SurfaceVariant.Container,
    [phoneSelectedBg]: `color-mix(in srgb, ${color.Primary.Main} 16%, transparent)`,
    [phoneSelectedOn]: color.Primary.Main,
  },
});

export const pane = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

export const paneHint = style({
  margin: 'auto',
  padding: toRem(24),
  maxWidth: toRem(320),
  fontSize: toRem(14),
  lineHeight: toRem(21),
  textAlign: 'center',
  color: phoneMuted,
});

/* An invite read beside the list */

export const invitePane = style({
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: toRem(560),
  margin: '0 auto',
  padding: `${toRem(72)} ${toRem(32)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(20),
  overflowY: 'auto',
});

export const inviteHead = style({ display: 'flex', alignItems: 'center', gap: toRem(16) });

export const inviteTitle = style({
  margin: 0,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  letterSpacing: '-0.015em',
  overflowWrap: 'anywhere',
});

export const inviteBy = style({ margin: 0, fontSize: toRem(14), color: phoneMuted });

export const inviteTopic = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(23),
  overflowWrap: 'anywhere',
});

export const facts = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const fact = style({ display: 'flex', alignItems: 'center', gap: toRem(10) });

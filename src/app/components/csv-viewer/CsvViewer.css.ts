import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { MOBILE_BREAKPOINT } from '../../hooks/useScreenSize';
import { phoneMuted, phoneRaised } from '../../styles/phoneTokens.css';

const PHONE = `screen and (max-width: ${MOBILE_BREAKPOINT}px)`;
/** Solid: rows scroll under the header. */
const headerColor = `color-mix(in srgb, ${color.Primary.Main} 8%, ${color.Background.Container})`;
const line = `${config.borderWidth.B300} solid ${color.Background.ContainerLine}`;

/** The dialog: like the other viewers on the desktop, the whole screen on a phone. */
export const CsvModal = style({
  minWidth: '85vw',
  minHeight: '90vh',
  '@media': {
    [PHONE]: {
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      maxHeight: '100dvh',
      borderRadius: 0,
      border: 'none',
    },
  },
});

export const CsvViewer = style([
  DefaultReset,
  {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    backgroundColor: color.Background.Container,
    color: color.Background.OnContainer,
  },
]);

/** The desktop's one bar: what the file is, the search, and what to do with it. */
export const DesktopHeader = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: config.space.S200,
  height: toRem(56),
  padding: `0 ${config.space.S300}`,
});
export const HeaderMark = style({ color: phoneMuted, flexShrink: 0 });
export const Muted = style({ color: phoneMuted });

/** Around the app bar, which would take another tone than the search under it on scroll. */
export const PhoneBar = style({ flexShrink: 0, backgroundColor: 'inherit' });

export const PhoneSearch = style({
  flexShrink: 0,
  padding: `0 ${toRem(16)} ${toRem(12)}`,
});

/** The field and its results in one pill, like the search of the phone's tabs. */
export const SearchField = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  height: toRem(36),
  width: toRem(340),
  flexShrink: 0,
  padding: `0 ${toRem(2)} 0 ${toRem(12)}`,
  borderRadius: toRem(8),
  backgroundColor: phoneRaised,
  color: phoneMuted,
  selectors: {
    '&:focus-within': { boxShadow: `inset 0 0 0 ${toRem(2)} ${color.Primary.Main}` },
  },
  '@media': {
    [PHONE]: {
      width: '100%',
      height: toRem(48),
      padding: `0 ${toRem(4)} 0 ${toRem(16)}`,
      borderRadius: toRem(24),
    },
  },
});
export const SearchInput = style({
  flexGrow: 1,
  minWidth: 0,
  height: '100%',
  padding: 0,
  border: 'none',
  outline: 'none',
  background: 'none',
  color: color.Background.OnContainer,
  font: 'inherit',
  fontSize: toRem(14),
  textOverflow: 'ellipsis',
  selectors: {
    '&::placeholder': { color: phoneMuted, opacity: 1 },
    '&::-webkit-search-cancel-button': { appearance: 'none' },
  },
  '@media': { [PHONE]: { fontSize: toRem(16) } },
});
export const SearchCount = style({
  flexShrink: 0,
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
});
export const SearchButton = style({
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(32),
  height: toRem(32),
  padding: 0,
  border: 'none',
  borderRadius: toRem(6),
  background: 'none',
  color: 'inherit',
  selectors: {
    '&:hover': { backgroundColor: color.Background.ContainerHover },
  },
  '@media': {
    [PHONE]: {
      position: 'relative',
      width: toRem(40),
      height: toRem(48),
      selectors: { '&:hover': { backgroundColor: 'transparent' } },
    },
  },
});

export const Notice = style({
  flexShrink: 0,
  padding: `0 ${toRem(16)} ${config.space.S300}`,
  color: phoneMuted,
});
export const Failure = style([Notice, { color: color.Critical.Main }]);

export const State = style({
  padding: config.space.S600,
  textAlign: 'center',
});
export const StateText = style({ maxWidth: toRem(420) });

export const PlainText = style({
  padding: `${config.space.S300} ${toRem(16)}`,
  fontFamily: 'var(--font-mono)',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const Grid = style({
  borderTop: line,
  outline: 'none',
});

export const GridFrame = style({
  position: 'relative',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
});
/** The keyboard's place while no cell is chosen, over the header that stays. */
export const GridFrameIdle = style({
  selectors: {
    '&:has(> :focus-visible)::after': {
      content: '""',
      position: 'absolute',
      inset: 0,
      zIndex: 3,
      border: `${toRem(2)} solid ${color.Primary.Main}`,
      pointerEvents: 'none',
    },
  },
});

export const Row = style({
  display: 'flex',
  width: '100%',
});

export const HeaderRow = style({
  position: 'sticky',
  top: 0,
  zIndex: 2,
});

export const Cell = style({
  position: 'absolute',
  height: '100%',
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  padding: `0 ${config.space.S300}`,
  borderBottom: line,
  backgroundColor: color.Background.Container,
  cursor: 'default',
  selectors: {
    [`${HeaderRow} &`]: { backgroundColor: headerColor },
  },
});

export const NumericCell = style({
  justifyContent: 'flex-end',
  fontVariantNumeric: 'tabular-nums',
});

export const PinnedCell = style({
  position: 'sticky',
  zIndex: 1,
  flexShrink: 0,
  borderRight: line,
});

export const NumberCell = style([
  Cell,
  PinnedCell,
  {
    left: 0,
    padding: `0 ${config.space.S200}`,
    justifyContent: 'flex-end',
    borderRight: 'none',
    fontVariantNumeric: 'tabular-nums',
    color: phoneMuted,
  },
]);

export const FoundCell = style({
  selectors: {
    '&, &&': {
      backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 20%, ${color.Background.Container})`,
    },
  },
});

export const ActiveCell = style({
  boxShadow: `inset 0 0 0 ${toRem(2)} ${color.Primary.Main}`,
});

export const CellBar = style({
  flexShrink: 0,
  borderTop: line,
  padding: `${toRem(4)} ${toRem(4)} ${toRem(16)} ${toRem(16)}`,
  '@media': {
    [PHONE]: { paddingBottom: `calc(${toRem(16)} + var(--phone-bottom))` },
  },
});

export const CellText = style({
  maxHeight: '25vh',
  marginRight: toRem(12),
  overflowY: 'auto',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  userSelect: 'text',
  WebkitUserSelect: 'text',
});

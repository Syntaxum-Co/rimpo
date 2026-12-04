import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { rimpoSidebar } from '../../../../../colors.css';
import {
  listRow,
  listRowContent,
  phoneFieldLine,
  phoneMuted,
  phoneRaised,
  phoneTabRootList,
} from '../chrome/chrome.css';

const ellipsis = {
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

/* Agents tab */

export const list = style([phoneTabRootList, { paddingTop: toRem(4) }]);

/** Agent and activity rows: no dividers, like Chats; the 72 dp rhythm separates them. */
export const rows = style({});
globalStyle(`${rows} ${listRow}`, { gap: toRem(14) });
globalStyle(`${rows} ${listRowContent}`, { borderBottomColor: 'transparent' });

export const sectionLabel = style({
  margin: 0,
  padding: `${toRem(18)} ${toRem(20)} ${toRem(6)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

export const empty = style({
  padding: `${toRem(20)} ${toRem(20)} ${toRem(8)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** "Agent directory unavailable": an inline note on the raised surface, not an error page. */
export const notice = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(12),
  margin: `${toRem(4)} ${toRem(16)} ${toRem(8)}`,
  padding: `${toRem(12)} ${toRem(14)}`,
  borderRadius: toRem(12),
  backgroundColor: phoneRaised,
  fontSize: toRem(13.5),
  lineHeight: toRem(19),
});

export const noticeIcon = style({
  display: 'flex',
  flexShrink: 0,
  marginTop: toRem(1),
  color: phoneMuted,
});

export const noticeTitle = style({
  display: 'block',
  fontWeight: 600,
});

export const noticeText = style({
  display: 'block',
  color: phoneMuted,
});

/** The agent's own mark: its picture, else a mint initial on petrol in both themes. */
export const agentMark = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
  backgroundColor: rimpoSidebar,
  color: color.Primary.Main,
  fontWeight: 700,
});

export const nameLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
});

export const name = style({
  ...ellipsis,
  minWidth: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  letterSpacing: '-0.005em',
});

/** The small "AI" tag after an agent's name. */
export const aiTag = style({
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  height: toRem(18),
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(6),
  backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 16%, transparent)`,
  color: color.Primary.Main,
  fontSize: toRem(11),
  lineHeight: toRem(18),
  fontWeight: 700,
  letterSpacing: '0.02em',
});

export const subtitle = style({
  ...ellipsis,
  display: 'block',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** A subtitle whose text truncates while its trailing count never does. */
export const subtitleLine = style({
  display: 'flex',
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const subtitleClip = style({ ...ellipsis, minWidth: 0 });

export const subtitleKeep = style({ flexShrink: 0, whiteSpace: 'nowrap' });

/** The 48 dp tile of the "Manage agents" row, matching the avatars above it. */
export const manageIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  borderRadius: toRem(14),
  backgroundColor: phoneRaised,
  color: color.Primary.Main,
});

/* Agent detail */

export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

export const detail = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  paddingBottom: `calc(${toRem(16)} + var(--phone-bottom))`,
});

export const hero = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(24)} ${toRem(24)} ${toRem(8)}`,
  textAlign: 'center',
});

export const heroName = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  margin: `${toRem(6)} 0 0`,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  letterSpacing: '-0.015em',
  wordBreak: 'break-word',
});

export const heroId = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
  wordBreak: 'break-all',
});

export const heroDescription = style({
  margin: `${toRem(6)} 0 0`,
  maxWidth: toRem(320),
  fontSize: toRem(15),
  lineHeight: toRem(21),
  wordBreak: 'break-word',
});

export const actions = style({
  padding: `${toRem(12)} ${toRem(20)} ${toRem(16)}`,
});

export const askButton = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(8),
  width: '100%',
  height: toRem(48),
  border: 'none',
  borderRadius: toRem(24),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  font: 'inherit',
  fontSize: toRem(15),
  fontWeight: 650,
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

export const group = style({
  borderTop: `${toRem(8)} solid ${color.Background.Container}`,
});

export const groupTitle = style({
  margin: 0,
  padding: `${toRem(16)} ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: color.Primary.Main,
});

export const groupNote = style({
  padding: `${toRem(4)} ${toRem(16)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/* Manage agents: the shared manager inside a phone screen */

export const manager = style({
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  paddingBottom: 'var(--phone-bottom)',
});

// The manager's native selects follow the phone fields, not the browser's light defaults.
globalStyle(`${manager} select`, {
  minHeight: toRem(48),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(12),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  fontSize: toRem(16),
});
globalStyle(`${manager} option`, {
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

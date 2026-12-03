import { globalStyle, keyframes, style } from '@vanilla-extract/css';
import { toRem } from 'folds';

/** Fixed palette of the sign-in screens; they stay dark in every theme. */
export const authColors = {
  page: '#0E171C',
  card: 'rgba(18, 31, 39, 0.9)',
  cardLine: '#22343E',
  field: '#121F27',
  fieldLine: '#263A45',
  text: '#E8EFEC',
  muted: '#8FA3A8',
  faint: '#6F8188',
  accent: '#8AD3B8',
  accentRing: 'rgba(138, 211, 184, 0.15)',
  onAccent: '#182C38',
  secondaryLine: '#2F4550',
  error: '#F2A4A4',
  errorLine: '#B55A5A',
  badge: '#264A45',
  onBadge: '#AFE5D0',
};

export const AuthLayout = style({
  position: 'relative',
  minHeight: '100%',
  height: '100%',
  backgroundColor: authColors.page,
  color: authColors.text,
  isolation: 'isolate',
});

export const AuthScroll = style({
  position: 'relative',
  zIndex: 1,
});

export const AuthMain = style({
  minHeight: '100vh',
  padding: `${toRem(48)} ${toRem(20)} ${toRem(72)}`,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(20),
});

export const AuthBrand = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  color: authColors.text,
  fontSize: toRem(20),
  fontWeight: 600,
  letterSpacing: '-0.01em',
});

export const AuthCard = style({
  width: '100%',
  maxWidth: toRem(360),
  backgroundColor: authColors.card,
  border: `1px solid ${authColors.cardLine}`,
  borderRadius: toRem(16),
  color: authColors.text,
  boxShadow: '0 24px 48px -24px rgba(0, 0, 0, 0.6)',
  backdropFilter: 'blur(2px)',
  overflow: 'hidden',
  transition: 'height 250ms ease-out',
  '@media': {
    '(prefers-reduced-motion: reduce)': { transition: 'none' },
  },
});

export const AuthCardContent = style({
  padding: `${toRem(24)} ${toRem(22)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(20),
});

// Fields: folds draws the input border as an inset shadow on the wrapper.
const field = `${AuthCard} div:has(> input)`;
globalStyle(field, {
  backgroundColor: authColors.field,
  color: authColors.text,
  borderRadius: toRem(8),
  boxShadow: `inset 0 0 0 1px ${authColors.fieldLine}`,
  transition: 'box-shadow 150ms ease',
});
globalStyle(`${AuthCard} div:has(> input:focus-visible), ${AuthCard} div:has(> input:focus)`, {
  boxShadow: `inset 0 0 0 1px ${authColors.accent}, 0 0 0 3px ${authColors.accentRing}`,
});
globalStyle(`${AuthCard} div:has(> input[aria-invalid="true"])`, {
  boxShadow: `inset 0 0 0 1px ${authColors.errorLine}`,
});
globalStyle(`${AuthCard} input::placeholder`, {
  color: authColors.faint,
  opacity: 1,
});
globalStyle(`${AuthCard} button[type="submit"]`, {
  borderRadius: toRem(8),
  fontWeight: 600,
});
globalStyle(`${AuthCard} a`, {
  color: authColors.accent,
});
globalStyle(`${AuthCard} label`, {
  color: authColors.muted,
});

export const AuthFooter = style({
  position: 'fixed',
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 1,
  padding: `${toRem(10)} ${toRem(16)}`,
  display: 'flex',
  justifyContent: 'center',
  flexWrap: 'wrap',
  gap: toRem(6),
  fontSize: toRem(12),
  color: authColors.faint,
  fontVariantNumeric: 'tabular-nums',
});

globalStyle(`${AuthFooter} a`, {
  color: 'inherit',
  textDecoration: 'none',
});
globalStyle(`${AuthFooter} a:hover, ${AuthFooter} a:focus-visible`, {
  color: authColors.text,
  textDecoration: 'underline',
});

export const AuthMuted = style({ color: authColors.muted });
export const AuthFaint = style({ color: authColors.faint });
export const AuthError = style({ color: authColors.error });

const spin = keyframes({ to: { transform: 'rotate(360deg)' } });
export const AuthSpinner = style({
  width: toRem(16),
  height: toRem(16),
  borderRadius: '50%',
  border: `2px solid currentColor`,
  borderRightColor: 'transparent',
  animation: `${spin} 700ms linear infinite`,
  '@media': {
    '(prefers-reduced-motion: reduce)': { animationDuration: '1.6s' },
  },
});

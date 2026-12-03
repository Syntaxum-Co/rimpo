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
  position: 'absolute',
  inset: 0,
  zIndex: 1,
  overflowY: 'auto',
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

// ---- Steps ----------------------------------------------------------------

const focusRing = {
  outline: 'none',
  boxShadow: `0 0 0 3px ${authColors.accentRing}, 0 0 0 1px ${authColors.accent}`,
};

export const StepTitle = style({
  margin: 0,
  fontSize: toRem(18),
  fontWeight: 600,
  lineHeight: 1.3,
  color: authColors.text,
});

export const StepSubtitle = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: 1.45,
  color: authColors.muted,
});

export const FieldLabel = style({
  fontSize: toRem(12),
  fontWeight: 600,
  color: authColors.muted,
});

export const FieldWrap = style({
  position: 'relative',
});

export const TextField = style({
  width: '100%',
  height: toRem(42),
  padding: `0 ${toRem(40)} 0 ${toRem(12)}`,
  backgroundColor: authColors.field,
  color: authColors.text,
  border: `1px solid ${authColors.fieldLine}`,
  borderRadius: toRem(8),
  fontSize: toRem(14),
  fontFamily: 'inherit',
  transition: 'border-color 150ms ease, box-shadow 150ms ease',
  selectors: {
    '&::placeholder': { color: authColors.faint, opacity: 1 },
    '&:focus': {
      outline: 'none',
      borderColor: authColors.accent,
      boxShadow: `0 0 0 3px ${authColors.accentRing}`,
    },
    '&[aria-invalid="true"]': { borderColor: authColors.errorLine },
    '&[aria-invalid="true"]:focus': {
      boxShadow: `0 0 0 3px rgba(181, 90, 90, 0.2)`,
    },
    '&[data-found="true"]': { borderColor: authColors.accent },
  },
});

const drawCheck = keyframes({
  from: { strokeDashoffset: 24 },
  to: { strokeDashoffset: 0 },
});

export const FieldCheck = style({
  position: 'absolute',
  right: toRem(12),
  top: '50%',
  width: toRem(18),
  height: toRem(18),
  marginTop: toRem(-9),
  color: authColors.accent,
  pointerEvents: 'none',
});

export const FieldCheckPath = style({
  strokeDasharray: 24,
  strokeDashoffset: 24,
  animation: `${drawCheck} 450ms ease-out forwards`,
  '@media': {
    '(prefers-reduced-motion: reduce)': { animation: 'none', strokeDashoffset: 0 },
  },
});

export const FieldMessage = style({
  minHeight: toRem(18),
  fontSize: toRem(12),
  lineHeight: 1.45,
  color: authColors.muted,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
});

export const FieldMessageError = style({ color: authColors.error });
export const FieldMessageSuccess = style({ color: authColors.accent });

const buttonBase = style({
  width: '100%',
  minHeight: toRem(42),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  fontFamily: 'inherit',
  fontSize: toRem(14),
  fontWeight: 600,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(8),
  cursor: 'pointer',
  textDecoration: 'none',
  transition: 'background-color 150ms ease, border-color 150ms ease, opacity 150ms ease',
  selectors: {
    '&:focus-visible': focusRing,
    '&:disabled': { cursor: 'default', opacity: 0.75 },
  },
});

export const PrimaryButton = style([
  buttonBase,
  {
    backgroundColor: authColors.accent,
    color: authColors.onAccent,
    border: `1px solid ${authColors.accent}`,
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: '#A0DEC7' },
    },
  },
]);

export const SecondaryButton = style([
  buttonBase,
  {
    backgroundColor: 'transparent',
    color: authColors.text,
    border: `1px solid ${authColors.secondaryLine}`,
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: 'rgba(232, 239, 236, 0.05)' },
    },
  },
]);

globalStyle(`${AuthCard} a${PrimaryButton}`, { color: authColors.onAccent });
globalStyle(`${AuthCard} a${SecondaryButton}`, { color: authColors.text });

export const TextButton = style({
  alignSelf: 'flex-start',
  padding: `${toRem(2)} ${toRem(4)}`,
  margin: `0 ${toRem(-4)}`,
  background: 'none',
  border: 'none',
  borderRadius: toRem(4),
  color: authColors.muted,
  fontFamily: 'inherit',
  fontSize: toRem(12),
  cursor: 'pointer',
  selectors: {
    '&:hover': { color: authColors.text },
    '&:focus-visible': focusRing,
  },
});

export const InlineLink = style({
  padding: 0,
  background: 'none',
  border: 'none',
  borderRadius: toRem(4),
  color: authColors.accent,
  fontFamily: 'inherit',
  fontSize: 'inherit',
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&:hover': { textDecoration: 'underline' },
    '&:focus-visible': focusRing,
  },
});

export const Suggestions = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: toRem(6),
});

export const Suggestion = style({
  padding: `${toRem(4)} ${toRem(10)}`,
  borderRadius: toRem(999),
  border: `1px solid ${authColors.secondaryLine}`,
  background: 'transparent',
  color: authColors.text,
  fontFamily: 'inherit',
  fontSize: toRem(12),
  cursor: 'pointer',
  selectors: {
    '&:hover': { borderColor: authColors.accent },
    '&:focus-visible': focusRing,
    '&[aria-pressed="true"]': { borderColor: authColors.accent, color: authColors.accent },
  },
});

export const ServerBlock = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  minWidth: 0,
});

export const ServerInitial = style({
  width: toRem(36),
  height: toRem(36),
  flexShrink: 0,
  borderRadius: toRem(8),
  backgroundColor: authColors.badge,
  color: authColors.onBadge,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: toRem(15),
  fontWeight: 600,
  textTransform: 'uppercase',
});

export const ServerInitialCompact = style({
  width: toRem(28),
  height: toRem(28),
  fontSize: toRem(13),
  borderRadius: toRem(6),
});

export const ServerName = style({
  fontSize: toRem(14),
  fontWeight: 600,
  color: authColors.text,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const ServerAddress = style({
  fontSize: toRem(12),
  color: authColors.muted,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const CardNote = style({
  margin: 0,
  fontSize: toRem(11),
  color: authColors.faint,
  textAlign: 'center',
});

export const CardDivider = style({
  height: 1,
  backgroundColor: authColors.cardLine,
  border: 'none',
  margin: 0,
});

// ---- Step transitions -----------------------------------------------------

const stepOut = keyframes({
  from: { opacity: 1, transform: 'translateY(0)' },
  to: { opacity: 0, transform: 'translateY(-8px)' },
});
const stepIn = keyframes({
  from: { opacity: 0, transform: 'translateY(8px)' },
  to: { opacity: 1, transform: 'translateY(0)' },
});

export const StepExit = style({
  animation: `${stepOut} 200ms ease-in forwards`,
  pointerEvents: 'none',
});
export const StepEnter = style({
  animation: `${stepIn} 250ms ease-out both`,
});

// Sideways, for phones: forwards leaves to the left, back leaves to the right.
const slideOut = (x: string) =>
  keyframes({
    from: { opacity: 1, transform: 'translateX(0)' },
    to: { opacity: 0, transform: `translateX(${x})` },
  });
const slideIn = (x: string) =>
  keyframes({
    from: { opacity: 0, transform: `translateX(${x})` },
    to: { opacity: 1, transform: 'translateX(0)' },
  });

export const StepExitX = style({
  animation: `${slideOut('-32px')} 200ms ease-in forwards`,
  pointerEvents: 'none',
});
export const StepEnterX = style({
  animation: `${slideIn('32px')} 250ms ease-out both`,
});
export const StepExitXBack = style({
  animation: `${slideOut('32px')} 200ms ease-in forwards`,
  pointerEvents: 'none',
});
export const StepEnterXBack = style({
  animation: `${slideIn('-32px')} 250ms ease-out both`,
});

export const VisuallyHidden = style({
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
});

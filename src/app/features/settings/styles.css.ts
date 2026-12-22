import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { duration, easing, MOTION_OK } from '../../styles/Motion.css';

export { GroupedCard as SequenceCardStyle } from '../../components/sequence-card/grouped.css';

export const Content = style({
  width: '100%',
  maxWidth: toRem(720),
});

/** A setting's current choice; opens its options. */
export const Select = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(8),
  minHeight: toRem(34),
  minWidth: toRem(116),
  maxWidth: toRem(288),
  padding: `0 ${toRem(8)} 0 ${toRem(12)}`,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
  borderRadius: toRem(8),
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  font: 'inherit',
  cursor: 'pointer',
  '@media': {
    [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
  },
  selectors: {
    '&:hover, &[aria-expanded="true"]': { backgroundColor: color.Surface.ContainerHover },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
    },
    '&:disabled': { opacity: config.opacity.Disabled, cursor: 'not-allowed' },
  },
});

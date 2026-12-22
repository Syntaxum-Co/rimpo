import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const Kbd = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: toRem(22),
  height: toRem(22),
  padding: `0 ${toRem(6)}`,
  border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
  borderRadius: toRem(6),
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  font: 'inherit',
  fontSize: toRem(12),
  lineHeight: 1,
});

export const Hint = style({ display: 'inline-flex', alignItems: 'center', gap: toRem(6) });

export const SectionLabel = style({ padding: `${toRem(10)} ${toRem(12)} ${toRem(4)}` });

export const ActionIcon = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(24),
  height: toRem(24),
});

export const ShortcutRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(16),
  minHeight: toRem(34),
});

export const Keys = style({ display: 'inline-flex', gap: toRem(4), flexShrink: 0 });

/** A row of the switcher; the one Enter opens is tinted. */
export const Row = style({
  selectors: {
    '&&[aria-selected="true"]': {
      backgroundColor: color.Primary.Container,
      color: color.Primary.OnContainer,
    },
  },
});

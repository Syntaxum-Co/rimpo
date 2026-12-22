import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

const line = {
  content: '""',
  flexGrow: 1,
  height: toRem(1),
  backgroundColor: color.Surface.ContainerLine,
};

export const TimelineMark = style({
  display: 'flex',
  alignItems: 'center',
  gap: config.space.S200,
  padding: `${toRem(12)} ${config.space.S400} ${toRem(8)}`,
  selectors: { '&::before': line, '&::after': line },
});

export const TimelineMarkUnread = style({
  selectors: {
    '&::before, &::after': { backgroundColor: color.Primary.Main, opacity: 0.45 },
  },
});

const chip = {
  padding: `${toRem(3)} ${toRem(10)}`,
  borderRadius: toRem(10),
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: config.fontWeight.W500,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
} as const;

export const MarkChip = style({
  ...chip,
  border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
  color: `color-mix(in srgb, ${color.Surface.OnContainer} 74%, transparent)`,
});

export const MarkUnreadChip = style({
  ...chip,
  border: `${config.borderWidth.B300} solid ${color.Primary.ContainerLine}`,
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});

import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { ContainerColor } from '../../../styles/ContainerColor.css';

export const RoomsInfoCard = style([
  ContainerColor({ variant: 'SurfaceVariant' }),
  {
    padding: `${config.space.S700} ${config.space.S300}`,
    borderRadius: config.radii.R400,
  },
]);

export const PublicRoomsError = style([
  ContainerColor({ variant: 'Critical' }),
  {
    padding: config.space.S300,
    borderRadius: config.radii.R400,
  },
]);

/* Featured page, in the welcome page's style: a plain heading, then bordered cards. */

export const ExploreContent = style({
  width: '100%',
  maxWidth: toRem(720),
  margin: '0 auto',
  padding: `${toRem(56)} ${config.space.S500} ${toRem(40)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(28),
});

export const ExploreTitle = style({
  margin: 0,
  fontSize: toRem(28),
  lineHeight: 1.2,
  fontWeight: 600,
  letterSpacing: '-0.015em',
  textWrap: 'balance',
  color: color.Background.OnContainer,
});

export const ExploreSubtitle = style({
  margin: `${toRem(6)} 0 0`,
  fontSize: toRem(15),
  lineHeight: 1.5,
  color: color.Background.OnContainer,
  opacity: 0.7,
});

export const EmptyCard = style({
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  border: `1px solid ${color.Surface.ContainerLine}`,
  borderRadius: toRem(12),
  padding: toRem(20),
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: toRem(8),
});

export const EmptyIcon = style({
  width: toRem(36),
  height: toRem(36),
  borderRadius: toRem(8),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  marginBottom: toRem(4),
});

export const EmptyText = style({
  textWrap: 'pretty',
  opacity: 0.8,
});

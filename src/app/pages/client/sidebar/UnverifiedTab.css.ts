import { style } from '@vanilla-extract/css';
import { color } from 'folds';

export const UnverifiedAvatar = style({
  backgroundColor: color.Critical.Container,
  color: color.Critical.OnContainer,
  borderColor: color.Critical.ContainerLine,
});

export const UnverifiedOtherAvatar = style({
  backgroundColor: color.Warning.Container,
  color: color.Warning.OnContainer,
  borderColor: color.Warning.ContainerLine,
});

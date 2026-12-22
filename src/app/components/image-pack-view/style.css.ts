import { style } from '@vanilla-extract/css';
import { color, config, DefaultReset, toRem } from 'folds';

export const ImagePackImage = style([
  DefaultReset,
  {
    width: toRem(36),
    height: toRem(36),
    objectFit: 'contain',
  },
]);

export const DeleteImageShortcode = style([
  DefaultReset,
  {
    color: color.Critical.Main,
    textDecoration: 'line-through',
  },
]);

export const ImagePackImageInputs = style([
  DefaultReset,
  {
    overflow: 'hidden',
    borderRadius: config.radii.R300,
  },
]);

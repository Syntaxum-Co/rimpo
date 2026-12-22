import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { phoneMuted } from '../../styles/phoneTokens.css';

export const line = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  marginTop: toRem(2),
  fontSize: toRem(12),
  lineHeight: toRem(16),
  color: phoneMuted,
});

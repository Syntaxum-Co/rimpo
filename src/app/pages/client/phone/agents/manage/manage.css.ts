import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { phoneMuted, phoneRaised } from '../../chrome/chrome.css';

/** "Off" beside a disabled agent's name. */
export const offTag = style({
  flexShrink: 0,
  height: toRem(18),
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(6),
  backgroundColor: phoneRaised,
  color: phoneMuted,
  fontSize: toRem(11),
  lineHeight: toRem(18),
  fontWeight: 700,
});

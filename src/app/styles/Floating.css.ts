import { globalStyle, keyframes } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { duration, easing, MOTION_OK } from './Motion.css';

/*
 * Everything folds floats over the page (menus, popouts, dialogs, tooltips) renders into
 * #portalContainer, so its corners and its entrance are set here once. `softExit` does the way
 * out. In there a popout is `div > div[positioned] > content` and a dialog is
 * `div > [backdrop] + div[center] > content`; neither moves the element that is measured.
 */
const CONTENT = '#portalContainer > div:not([role=tooltip]) > div > *';

const rise = keyframes({ from: { opacity: 0, transform: `translateY(${toRem(6)})` } });
const fade = keyframes({ from: { opacity: 0 } });

globalStyle('#portalContainer > div:not([role=tooltip]) > div[style] > *', {
  borderRadius: toRem(12),
});
globalStyle(CONTENT, {
  '@media': {
    [MOTION_OK]: { animation: `${rise} ${duration.Base} ${easing.Enter} backwards` },
  },
});
globalStyle('#portalContainer > [role=tooltip]', {
  '@media': {
    [MOTION_OK]: { animation: `${fade} ${duration.Fast} ${easing.Enter} backwards` },
  },
});

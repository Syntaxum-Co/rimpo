import { createVar, globalStyle } from '@vanilla-extract/css';
import { color } from 'folds';
import { rimpoAccent } from '../../colors.css';
import { washHue } from './Wash.css';

/*
 * Phone tokens (visual v2), built on main's theme colors. Light values are the default; dark
 * themes override them on the body, so sheets portaled to the body get them too.
 */
const raisedVar = createVar();
const selectedBgVar = createVar();
const selectedOnVar = createVar();
const navBgVar = createVar();
const mentionOnVar = createVar();

globalStyle('body', {
  vars: {
    [raisedVar]: color.Background.ContainerHover,
    [selectedBgVar]: color.Primary.Container,
    [selectedOnVar]: color.Primary.OnContainer,
    [navBgVar]: color.Surface.Container,
    [mentionOnVar]: `color-mix(in srgb, ${rimpoAccent.Main} 62%, black)`,
  },
});

globalStyle('body.dark-theme, body.butter-theme', {
  vars: {
    [raisedVar]: color.SurfaceVariant.Container,
    [selectedBgVar]: `color-mix(in srgb, ${color.Primary.Main} 16%, transparent)`,
    [selectedOnVar]: color.Primary.Main,
    [navBgVar]: color.Background.ContainerActive,
    [mentionOnVar]: `color-mix(in srgb, ${rimpoAccent.Main} 62%, white)`,
  },
});

/** Top of the tab roots' header, which fades into the content; the status bar takes it too. */
export const phoneHeaderTop = `color-mix(in srgb, ${washHue} 15%, ${color.Background.Container})`;
/** Search pill, chips and other fills raised off the content background. */
export const phoneRaised = raisedVar;
/** Selected chip and active tab: a mint tint. */
export const phoneSelectedBg = selectedBgVar;
export const phoneSelectedOn = selectedOnVar;
export const phoneNavBg = navBgVar;
/** Secondary text (times, previews, labels): at least 4.5:1 on the background and surfaces. */
export const phoneMuted = `color-mix(in srgb, ${color.Background.OnContainer} 70%, ${color.Background.Container})`;
/** Borders of text fields and outlined buttons: at least 3:1 on the background and surfaces. */
export const phoneFieldLine = `color-mix(in srgb, ${color.Background.OnContainer} 52%, ${color.Background.Container})`;
/** A mention of the user in a message: coral text on a coral tint (attention only). */
export const phoneMentionBg = `color-mix(in srgb, ${rimpoAccent.Main} 18%, transparent)`;
export const phoneMentionOn = mentionOnVar;

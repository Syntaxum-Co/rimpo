import { createVar, globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

/*
 * The app's soft gradients: one tint that always fades into the background, mint in light themes
 * and petrol in dark ones. They mark where something begins (a page with a large title, a space,
 * the tabs of the phone). Lists, messages, cards and buttons stay flat.
 */
export const washHue = createVar();
globalStyle('body', { vars: { [washHue]: color.Primary.Main } });
globalStyle('body.dark-theme, body.butter-theme', { vars: { [washHue]: '#4C93A3' } });

const tint = (amount: number) => `color-mix(in srgb, ${washHue} ${amount}%, transparent)`;

/** From the top of a page, behind its title. */
export const TopWash = style({
  backgroundImage: `linear-gradient(180deg, ${tint(14)} 0%, ${tint(6)} 45%, ${tint(0)} 100%)`,
  backgroundSize: `100% ${toRem(280)}`,
  backgroundRepeat: 'no-repeat',
});

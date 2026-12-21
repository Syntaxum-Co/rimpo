import { globalStyle, keyframes, style } from '@vanilla-extract/css';

/**
 * The app's only motion values, for desktop and phone. Movement confirms an action or shows
 * where something came from; it never delays one, loops for decoration or shifts the layout.
 */
export const duration = {
  /** Hover, press, color changes. */
  Fast: '120ms',
  /** Small things entering: menus, chips, badges, rows. */
  Base: '180ms',
  /** Panels, sheets and pushed screens. */
  Slow: '250ms',
} as const;

export const easing = {
  /** Moves that start and end on screen. */
  Standard: 'cubic-bezier(0.2, 0, 0, 1)',
  /** Things that enter. */
  Enter: 'cubic-bezier(0, 0, 0, 1)',
  /** Things that leave. */
  Exit: 'cubic-bezier(0.3, 0, 1, 1)',
  /** A slight overshoot, for small confirmations (a reaction, a badge, an icon). */
  Soft: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
} as const;

/** Every animation goes under this query, so reduced motion is the default without it. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';
const HOVER_AND_MOTION_OK = `(hover: hover) and ${MOTION_OK}`;

/** Interactive surfaces: soft color changes and a small press. */
export const Pressable = style({
  '@media': {
    [MOTION_OK]: {
      transition: [
        `background-color ${duration.Fast} ${easing.Standard}`,
        `border-color ${duration.Fast} ${easing.Standard}`,
        `color ${duration.Fast} ${easing.Standard}`,
        `transform ${duration.Fast} ${easing.Standard}`,
      ].join(', '),
      selectors: { '&:active:not(:disabled)': { transform: 'scale(0.97)' } },
    },
  },
});

const fadeIn = keyframes({ from: { opacity: 0 } });
const riseIn = keyframes({ from: { opacity: 0, transform: 'translateY(6px)' } });
const popIn = keyframes({ from: { opacity: 0, transform: 'scale(0.8)' } });

const entering = (name: string, time: string, curve: string) =>
  style({ '@media': { [MOTION_OK]: { animation: `${name} ${time} ${curve} backwards` } } });

/** Content replacing other content: a tab, a pane, a loaded list. */
export const FadeIn = entering(fadeIn, duration.Base, easing.Enter);
/** Menus, toasts, a message you just sent. */
export const RiseIn = entering(riseIn, duration.Base, easing.Enter);
/** Badges, reactions, the send button appearing. */
export const PopIn = entering(popIn, duration.Base, easing.Soft);

const ring = keyframes({
  '25%': { transform: 'rotate(12deg)' },
  '55%': { transform: 'rotate(-9deg)' },
  '80%': { transform: 'rotate(4deg)' },
});

/**
 * Icon gestures. Put one on the button; its icon answers hover and keyboard focus once, with a
 * move that suits its meaning. Leave an icon still when no gesture fits it.
 */
/** Bell. */
export const IconRing = style({});
/** Plus, settings. */
export const IconTurn = style({});
/** Send, forward, next. */
export const IconNudge = style({});
/** Navigation and everything else that deserves an answer. */
export const IconLift = style({});

globalStyle(`${IconRing} svg`, { transformOrigin: '50% 10%' });
globalStyle(`${IconRing}:hover svg, ${IconRing}:focus-visible svg`, {
  '@media': { [HOVER_AND_MOTION_OK]: { animation: `${ring} 450ms ${easing.Standard}` } },
});

const iconTransform = (className: string, transform: string) => {
  globalStyle(`${className} svg`, {
    '@media': {
      [HOVER_AND_MOTION_OK]: { transition: `transform ${duration.Base} ${easing.Soft}` },
    },
  });
  globalStyle(`${className}:hover svg, ${className}:focus-visible svg`, {
    '@media': { [HOVER_AND_MOTION_OK]: { transform } },
  });
};
iconTransform(IconTurn, 'rotate(45deg)');
iconTransform(IconNudge, 'translateX(2px)');
iconTransform(IconLift, 'translateY(-1px) scale(1.06)');

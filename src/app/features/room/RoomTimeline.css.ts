import { globalStyle, style } from '@vanilla-extract/css';
import { RecipeVariants, recipe } from '@vanilla-extract/recipes';
import { DefaultReset, color, config, toRem } from 'folds';
import {
  AvatarBase,
  MessageTextBody,
  Username,
  UsernameBold,
} from '../../components/message/layout/layout.css';
import { MessageAvatar } from './message/styles.css';
import {
  phoneMentionBg,
  phoneMentionOn,
  phoneMuted,
  phoneRaised,
} from '../../styles/phoneTokens.css';

export const TimelineFloat = recipe({
  base: [
    DefaultReset,
    {
      position: 'absolute',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 1,
      minWidth: 'max-content',
    },
  ],
  variants: {
    position: {
      Top: {
        top: config.space.S400,
      },
      Bottom: {
        bottom: config.space.S400,
      },
    },
  },
  defaultVariants: {
    position: 'Top',
  },
});

export type TimelineFloatVariants = RecipeVariants<typeof TimelineFloat>;

/* Phones (RoomTimeline `phone`): Slack-style rows sized for touch. */

export const PhoneTimeline = style({});

// Rows are tapped and long-pressed, not selected: Copy is in the actions sheet.
globalStyle(`${PhoneTimeline} [data-message-id]`, {
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
});

// 36 dp rounded-square avatars.
globalStyle(`${PhoneTimeline} ${MessageAvatar}`, {
  width: toRem(36),
  height: toRem(36),
  borderRadius: toRem(9),
});

globalStyle(`${PhoneTimeline} ${AvatarBase}`, { transform: 'none' });

// Name 14 sp semibold, time 11 sp, body 15 sp.
globalStyle(`${PhoneTimeline} ${Username} *`, { fontSize: toRem(14), lineHeight: toRem(20) });
globalStyle(`${PhoneTimeline} ${UsernameBold}`, { fontWeight: 600 });
globalStyle(`${PhoneTimeline} [data-message-id] time`, {
  fontSize: toRem(11),
  lineHeight: toRem(16),
});
// The recipe's base class is the first one it returns without variants.
const messageTextBodyBase = MessageTextBody().split(' ')[0];
globalStyle(`${PhoneTimeline} .${messageTextBodyBase}`, {
  fontSize: toRem(15),
  lineHeight: toRem(22),
});

/** Day separators: a centered chip on the raised surface. */
export const PhoneDayChipRow = style({
  display: 'flex',
  justifyContent: 'center',
  padding: `${toRem(10)} ${toRem(16)} ${toRem(6)}`,
});

export const PhoneDayChip = style({
  padding: `${toRem(5)} ${toRem(12)}`,
  borderRadius: toRem(12),
  backgroundColor: phoneRaised,
  color: phoneMuted,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
});

// A mention of the user: coral text on a coral tint. Other mentions keep main's neutral style.
globalStyle(`${PhoneTimeline} [data-mention-self]`, {
  backgroundColor: phoneMentionBg,
  color: phoneMentionOn,
  boxShadow: 'none',
  padding: `0 ${toRem(4)}`,
  borderRadius: toRem(5),
  fontWeight: 600,
});

/** "New messages": a quiet mint rule with its label, not a solid badge. */
export const PhoneNewDivider = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(10)} ${toRem(16)}`,
  color: color.Primary.Main,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  selectors: {
    '&::before, &::after': {
      content: '""',
      flexGrow: 1,
      height: toRem(1),
      backgroundColor: 'currentColor',
      opacity: 0.4,
    },
  },
});

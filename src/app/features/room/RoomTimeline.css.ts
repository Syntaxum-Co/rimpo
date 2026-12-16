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
import { Emoticon, EmoticonBase, Heading, TableScroll } from '../../styles/CustomHtml.css';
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

// Phones: a round button at the bottom end, as Android chat apps use,
// instead of a centred pill over the messages.
export const PhoneJumpLatest = style([
  DefaultReset,
  {
    position: 'absolute',
    right: 16,
    bottom: 12,
    zIndex: 1,
    width: 44,
    height: 44,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    border: 'none',
    color: color.SurfaceVariant.OnContainer,
    backgroundColor: color.SurfaceVariant.Container,
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.18), 0 1px 2px rgba(0, 0, 0, 0.12)',
    WebkitTapHighlightColor: 'transparent',
    selectors: {
      '&:active': { backgroundColor: color.SurfaceVariant.ContainerActive },
      '&:focus-visible': { outline: `2px solid ${color.Primary.Main}`, outlineOffset: 2 },
    },
  },
]);

export type TimelineFloatVariants = RecipeVariants<typeof TimelineFloat>;

/* Phones (RoomTimeline `phone`): Slack-style rows sized for touch. */

export const PhoneTimeline = style({});

// Rows are tapped and long-pressed, not selected: Copy is in the actions sheet.
globalStyle(`${PhoneTimeline} [data-message-id]`, {
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
});

// Emoji in text: Cinny draws them in a 1em box at 1.33em, centred with `vertical-align: middle`
// and raised by 0.35em, which on a phone reads as oversized and off the line of the text. Here
// they are plain inline text on the same baseline, barely larger than the letters.
const emoticon = Emoticon().split(' ')[0];
globalStyle(`${PhoneTimeline} .${EmoticonBase}`, {
  display: 'inline',
  height: 'auto',
  padding: 0,
  verticalAlign: 'baseline',
});
globalStyle(`${PhoneTimeline} .${emoticon}`, {
  display: 'inline',
  height: 'auto',
  minWidth: 0,
  fontSize: '1.1em',
  lineHeight: 'inherit',
  verticalAlign: 'baseline',
  top: 0,
});
// Custom (image) emoji: centred on the letters rather than standing on the baseline.
globalStyle(`${PhoneTimeline} .${emoticon} img`, {
  height: '1.2em',
  verticalAlign: '-0.25em',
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

// Emoji-only messages (up to 10 emoji) stay large: the 15 sp body size above would otherwise
// win over the recipe's jumbo variant.
const messageTextBodyJumbo = MessageTextBody({ jumboEmoji: true })
  .split(' ')
  .filter((name) => name !== messageTextBodyBase)
  .join('.');
globalStyle(`${PhoneTimeline} .${messageTextBodyBase}.${messageTextBodyJumbo}`, {
  fontSize: toRem(30),
  lineHeight: toRem(40),
});

// Headings in messages (agent reports) at phone sizes: one step above the body, with room
// for a leading emoji, which is taller than the text and touched the name row above.
globalStyle(`${PhoneTimeline} .${messageTextBodyBase} .${Heading}`, {
  fontSize: toRem(17),
  lineHeight: toRem(26),
  fontWeight: 650,
  letterSpacing: 'normal',
  marginTop: toRem(10),
  marginBottom: toRem(6),
});
globalStyle(`${PhoneTimeline} .${messageTextBodyBase} .${Heading}:first-child`, {
  marginTop: toRem(4),
});

// Tables keep each word whole: labels never split mid-word ("aberto/s"); a value too long for
// the screen may break anywhere, and a table wider than the screen scrolls sideways.
globalStyle(`${PhoneTimeline} ${TableScroll} td, ${PhoneTimeline} ${TableScroll} th`, {
  wordBreak: 'normal',
  overflowWrap: 'break-word',
  padding: `${toRem(6)} ${toRem(10)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  verticalAlign: 'top',
});
globalStyle(`${PhoneTimeline} ${TableScroll} td:not(:first-child)`, {
  overflowWrap: 'anywhere',
});
globalStyle(`${PhoneTimeline} ${TableScroll} td:first-child`, {
  fontWeight: 600,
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

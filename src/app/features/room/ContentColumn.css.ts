import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';

/**
 * The room's one reading column: the timeline, the typing line, the composer and the
 * "following" line all sit in it, so their edges line up. About 900 px of text plus the
 * avatar gutter, centred when the room is wider.
 */
const COLUMN = toRem(960);

export const ContentColumn = style({
  width: '100%',
  maxWidth: COLUMN,
  marginInline: 'auto',
});

// The scroll area's track takes this much of the timeline's width, and none of the composer's.
const SCROLL_TRACK = toRem(16);

/** The same column inside the timeline's scroll area. */
export const TimelineColumn = style({
  width: '100%',
  maxWidth: COLUMN,
  marginLeft: `max(0px, calc((100% + ${SCROLL_TRACK} - ${COLUMN}) / 2))`,
});

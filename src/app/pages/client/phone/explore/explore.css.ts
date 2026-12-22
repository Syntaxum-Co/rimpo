import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { listRow, listRowContent, phoneMuted } from '../chrome/chrome.css';
import { searchForm } from '../create/create.css';

/** The search field under the bar, in the search pill's place on the tab roots. */
export const search = style({
  flexShrink: 0,
  padding: `${toRem(4)} ${toRem(16)} 0`,
});
globalStyle(`${search} ${searchForm}`, { margin: 0, height: toRem(46), borderRadius: toRem(23) });

export const list = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingTop: toRem(2),
  paddingBottom: `calc(${toRem(16)} + var(--phone-bottom))`,
});
// The 72 dp rhythm separates the rows, as in Rooms.
globalStyle(`${list} ${listRow}`, { gap: toRem(14) });
globalStyle(`${list} ${listRowContent}`, { borderBottomColor: 'transparent' });

export const name = style({ fontWeight: 600 });

/** The mint tile of a row that is an action (join by address). */
export const actionIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  borderRadius: toRem(14),
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});

/** A room you are already in: words and a check, not a button. */
export const joined = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(4),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
  color: phoneMuted,
});

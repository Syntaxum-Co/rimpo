import { globalStyle } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

// Fallback keyboard focus ring for clickable elements that have no focus style of
// their own. `:where` keeps it at the lowest specificity, so folds components and
// rows with their own ring (room list items, composer) keep theirs.
globalStyle(
  ':where(a, button, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"]):focus-visible',
  {
    outline: `${toRem(2)} solid ${color.Primary.Main}`,
    outlineOffset: toRem(2),
  }
);

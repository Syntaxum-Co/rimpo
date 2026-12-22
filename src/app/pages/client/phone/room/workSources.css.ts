import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

const action = { fontSize: toRem(14), fontWeight: 600 };

export const trust = style({ ...action, color: color.Primary.Main });
export const remove = style({ ...action, color: color.Critical.Main });
export const error = style({ color: color.Critical.Main });

export const search = style({ flexGrow: 0, margin: `${toRem(8)} ${toRem(16)}` });

/** Room for the five suggestions, so the field stays in place while typing. */
export const people = style({ minHeight: `min(${toRem(280)}, 40vh)` });

import { createVar, globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { BubbleContent } from '../../../components/message/layout/layout.css';
import { card } from '../AgentSurface.css';

// What lies behind a figure: the first column of a table and the rims of markers are painted
// with it. The series colors are checked against both.
const behind = createVar();

/** A table or a chart: a card of its own, except inside a card or a bubble, never a box in a box. */
export const figure = style({
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S300,
  width: '100%',
  minWidth: 0,
  padding: `${config.space.S300} ${config.space.S400}`,
  borderRadius: config.radii.R400,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  vars: { [behind]: color.Surface.Container },
  selectors: {
    [`${card} &, ${BubbleContent} &`]: {
      padding: 0,
      border: 'none',
      borderRadius: 0,
      backgroundColor: 'transparent',
      vars: { [behind]: color.SurfaceVariant.Container },
    },
    // Without a frame, space tells two figures apart.
    [`${card} &:not(:first-child), ${BubbleContent} &:not(:first-child)`]: {
      marginTop: config.space.S400,
    },
  },
});

export const caption = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S100,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const title = style({ fontWeight: 600, overflowWrap: 'anywhere' });
export const muted = style({ opacity: 0.8 });

export const header = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: config.space.S200,
  minWidth: 0,
});
export const headerTitle = style([title, { flexGrow: 1, minWidth: 0 }]);

/** The controls of a figure, beside its title: they stay in place when what is below changes. */
export const tools = style({
  display: 'flex',
  flexShrink: 0,
  // Level with the title's first line, and the last icon on the figure's edge.
  margin: `${toRem(-6)} ${toRem(-8)} ${toRem(-6)} 0`,
});
export const toolsPhone = style({
  // The 48 dp areas reach over the text below.
  position: 'relative',
  zIndex: 1,
  gap: config.space.S200,
  margin: `${toRem(-10)} ${toRem(-10)} ${toRem(-10)} 0`,
});
export const tool = style({ width: toRem(32), height: toRem(32) });
export const toolPhone = style({ width: toRem(40), height: toRem(40) });

export const more = style({ alignSelf: 'flex-start' });
export const morePhone = style([
  more,
  {
    minHeight: toRem(40),
    paddingLeft: toRem(16),
    paddingRight: toRem(16),
    borderRadius: toRem(20),
  },
]);

export const error = style({ color: color.Critical.Main });

// Table

/** Only the table scrolls sideways, never the message. */
export const scroll = style({
  overflowX: 'auto',
  minWidth: 0,
  overscrollBehaviorX: 'contain',
  // A shade at the right edge while there is more that way; the table's end covers it.
  background: [
    `linear-gradient(to right, transparent, ${behind} 60%) right / ${toRem(
      40
    )} 100% no-repeat local`,
    `linear-gradient(to left, ${color.Other.Shadow}, transparent) right / ${toRem(
      12
    )} 100% no-repeat scroll`,
  ].join(', '),
  selectors: {
    '&:focus-visible': {
      outline: `${config.borderWidth.B600} solid ${color.Primary.Main}`,
      outlineOffset: toRem(2),
    },
  },
});

export const table = style({
  // Separate borders, so the first column keeps its own while the others pass behind it.
  borderCollapse: 'separate',
  borderSpacing: 0,
  minWidth: '100%',
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

globalStyle(`${table} th, ${table} td`, {
  padding: `${config.space.S200} ${config.space.S300}`,
  textAlign: 'start',
  verticalAlign: 'top',
  fontWeight: 'inherit',
});

/** Cells keep a readable width: the table scrolls before its text is squeezed. */
export const cell = style({
  width: 'max-content',
  maxWidth: toRem(220),
  overflowWrap: 'break-word',
});

globalStyle(`${table} thead th`, {
  fontWeight: 600,
  verticalAlign: 'bottom',
  borderBottom: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
});

globalStyle(`${table} tr > :first-child`, {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  paddingLeft: 0,
  backgroundColor: behind,
});

globalStyle(`${table} tr > :first-child .${cell}`, { maxWidth: toRem(160) });
globalStyle(`${table} tr > :last-child`, { paddingRight: 0 });

/** While columns pass behind the first one, a line says where it ends. */
export const scrolls = style({});
globalStyle(`${scrolls} tr > :first-child`, {
  borderRight: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
});

export const numeric = style({});
globalStyle(`${table} .${numeric}`, {
  textAlign: 'end',
  fontVariantNumeric: 'tabular-nums',
});
globalStyle(`${table} .${numeric} > .${cell}`, { marginInlineStart: 'auto' });
globalStyle(`${table} tbody .${numeric} > .${cell}`, { maxWidth: 'none', whiteSpace: 'nowrap' });

// Stats

export const stats = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: config.space.S400,
  minWidth: 0,
  margin: `${config.space.S200} 0`,
});

// As wide as its number needs, which never breaks.
export const stat = style({ flex: `1 1 ${toRem(130)}`, overflowWrap: 'anywhere' });

globalStyle(`${stat} dd`, { margin: 0 });

export const statValue = style({
  fontSize: toRem(20),
  lineHeight: toRem(28),
  fontWeight: 600,
});
export const statNumber = style([statValue, { whiteSpace: 'nowrap' }]);

export const statChange = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: config.space.S100,
});

export const statTrend = style({ flexShrink: 0, marginTop: toRem(2) });

// Chart

/** The plot's text is measured with this font before it is drawn. */
export const plot = style({
  width: '100%',
  minWidth: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
});

export const svg = style({
  display: 'block',
  overflow: 'visible',
  fontVariantNumeric: 'tabular-nums',
});

export const svgText = style({ fill: 'currentColor', opacity: 0.8 });
export const svgValue = style({ fill: 'currentColor' });
export const grid = style({ stroke: color.SurfaceVariant.ContainerLine, strokeWidth: 1 });
export const axis = style({ stroke: 'currentColor', strokeWidth: 1, opacity: 0.5 });
export const band = style({ fill: 'currentColor', opacity: 0.08 });
export const ring = style({ stroke: behind, strokeWidth: 4 });

const slots = {
  1: 'var(--chart-1)',
  2: 'var(--chart-2)',
  3: 'var(--chart-3)',
  4: 'var(--chart-4)',
  5: 'var(--chart-5)',
  6: 'var(--chart-6)',
};

// Forced colors would paint every bar and marker alike.
export const fill = styleVariants(slots, (value) => ({
  fill: value,
  forcedColorAdjust: 'none' as const,
}));
export const line = styleVariants(slots, (value) => ({
  fill: 'none',
  stroke: value,
  strokeWidth: 2,
  strokeLinejoin: 'round' as const,
  strokeLinecap: 'round' as const,
  forcedColorAdjust: 'none' as const,
}));
export const bar = styleVariants(slots, (value) => ({
  backgroundColor: value,
  forcedColorAdjust: 'none' as const,
}));

// Bars that lie down: a name above, then the bar with its value.
export const rows = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) max-content',
  columnGap: config.space.S200,
  rowGap: toRem(4),
  alignItems: 'center',
  fontSize: toRem(14),
  lineHeight: toRem(20),
});
export const rowsMarked = style({
  gridTemplateColumns: 'max-content minmax(0, 1fr) max-content',
});
export const rowLabel = style({ minWidth: 0 });
// Short names stand beside their bar; longer ones have a line of their own above it.
export const rowsBeside = style({
  gridTemplateColumns: 'max-content minmax(0, 1fr) max-content',
  rowGap: config.space.S200,
});
export const rowLabelAbove = style({
  gridColumn: '1 / -1',
  overflowWrap: 'anywhere',
  selectors: { '&:not(:first-child)': { marginTop: config.space.S200 } },
});
export const rowValue = style({ textAlign: 'end', fontVariantNumeric: 'tabular-nums' });

export const track = style({ position: 'relative', height: toRem(12) });
export const trackBar = style({
  position: 'absolute',
  top: 0,
  bottom: 0,
  minWidth: toRem(2),
});
export const trackForward = style({ borderRadius: `0 ${toRem(4)} ${toRem(4)} 0` });
export const trackBack = style({ borderRadius: `${toRem(4)} 0 0 ${toRem(4)}` });
export const trackZero = style({
  position: 'absolute',
  top: toRem(-2),
  bottom: toRem(-2),
  width: 1,
  backgroundColor: 'currentColor',
  opacity: 0.5,
});

export const readout = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S100,
  minWidth: 0,
});

export const readoutPoint = style({
  display: 'flex',
  alignItems: 'baseline',
  gap: config.space.S200,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const legend = style({
  display: 'grid',
  columnGap: config.space.S400,
  rowGap: config.space.S100,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const legendItem = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: config.space.S200,
  minWidth: 0,
});
export const legendMark = style({ flexShrink: 0, marginTop: toRem(2) });
export const legendLabel = style({ minWidth: 0, overflowWrap: 'anywhere' });
export const value = style({
  flexShrink: 0,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
});

export const source = style({ opacity: 0.8, minWidth: 0, overflowWrap: 'anywhere' });

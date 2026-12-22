import type { ChartData } from './workData';

/*
 * The arithmetic of a chart, apart from its drawing: the axis, which labels fit, and whether
 * bars stand as columns or lie as rows. Lengths are in pixels.
 */

export type Scale = { ticks: number[]; min: number; max: number };

const STEPS = [1, 2, 2.5, 5, 10];

/** An axis of round numbers, about `count` of them, that holds every value. */
export const niceScale = (
  values: (number | null)[],
  { fromZero, count = 4 }: { fromZero: boolean; count?: number }
): Scale => {
  const known = values.filter((value): value is number => value !== null);
  let low = known.length ? Math.min(...known) : 0;
  let high = known.length ? Math.max(...known) : 1;
  // Bars start at zero. A line does too unless that would flatten it.
  if (fromZero || low === high || (low > 0 && low <= high / 2)) low = Math.min(0, low);
  if (fromZero || low === high || (high < 0 && high >= low / 2)) high = Math.max(0, high);
  if (low === high) high = low + 1;

  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const whole = known.every(Number.isInteger);
  let step = power * (STEPS.find((option) => option * power >= rough * 0.999) ?? 10);
  // No half cases on an axis that counts cases.
  if (whole && !Number.isInteger(step)) step = step < 1 ? 1 : 5;

  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  const ticks = Array.from({ length: last - first + 1 }, (_, index) =>
    // Without the binary noise of 3 * 0.1; `+ 0` also turns -0 into 0.
    Number(((first + index) * step + 0).toPrecision(15))
  );
  return { ticks, min: ticks[0], max: ticks[ticks.length - 1] };
};

export type PlacedLabel = { index: number; center: number };

const LABEL_GAP = 8;

/**
 * The labels to write under a plot, all of them or every second, third…, so that none touches
 * the next. The last label is always one of them: on a line it is the latest. A label at an edge moves in to stay inside `width`.
 */
export const placeLabels = (
  widths: number[],
  position: (index: number) => number,
  width: number
): PlacedLabel[] => {
  for (let every = 1; every < widths.length; every += 1) {
    const placed: PlacedLabel[] = [];
    let end = -LABEL_GAP;
    let fits = true;
    for (let index = (widths.length - 1) % every; index < widths.length && fits; index += every) {
      const half = widths[index] / 2;
      const center = Math.max(half, Math.min(width - half, position(index)));
      fits = center - half >= end + LABEL_GAP;
      end = center + half;
      placed.push({ index, center });
    }
    if (fits) return placed;
  }
  const last = widths.length - 1;
  const half = widths[last] / 2;
  return [{ index: last, center: Math.max(half, Math.min(width - half, position(last))) }];
};

export const BAR_GAP = 2;
const MAX_BAR = 24;
const MIN_BAR = 6;
// Room for the series' marker on top of each column.
const MIN_MARKED_BAR = 9;

/** How thick each column is when `bars` of them share a band. */
export const columnWidth = (band: number, bars: number): number => {
  const air = Math.max(6, band * 0.2);
  return Math.min(MAX_BAR, (band - air - BAR_GAP * (bars - 1)) / bars);
};

/** Columns only when each is thick enough and every label fits under its own; rows otherwise. */
export const fitsColumns = (
  labelWidths: number[],
  seriesCount: number,
  plotWidth: number
): boolean => {
  const band = plotWidth / labelWidths.length;
  return (
    columnWidth(band, seriesCount) >= (seriesCount > 1 ? MIN_MARKED_BAR : MIN_BAR) &&
    labelWidths.every((width) => width <= band - LABEL_GAP)
  );
};

/** The stretches of a line without a missing value, as indexes. */
export const lineSegments = (values: (number | null)[]): number[][] =>
  values.reduce<number[][]>((segments, value, index) => {
    if (value === null) return segments;
    if (index > 0 && values[index - 1] !== null) segments[segments.length - 1].push(index);
    else segments.push([index]);
    return segments;
  }, []);

export const chartScale = ({ kind, series }: ChartData): Scale =>
  niceScale(
    series.flatMap(({ values }) => values),
    { fromZero: kind === 'bar' }
  );

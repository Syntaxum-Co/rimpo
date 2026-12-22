import React from 'react';
import * as css from './work.css';

/** The series' place in the fixed order of colors and shapes. */
export type SeriesSlot = keyof typeof css.fill;
export const seriesSlot = (index: number): SeriesSlot => (index + 1) as SeriesSlot;

// Every shape covers about the same area as a circle of radius r.
const SHAPES: Record<SeriesSlot, (r: number) => string> = {
  1: (r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
  2: (r) => {
    const a = r * 0.88;
    return `M${-a} ${-a}H${a}V${a}H${-a}Z`;
  },
  3: (r) => `M0 ${-r * 1.25}L${r * 1.2} ${r * 0.9}H${-r * 1.2}Z`,
  4: (r) => {
    const a = r * 1.25;
    return `M0 ${-a}L${a} 0L0 ${a}L${-a} 0Z`;
  },
  5: (r) => `M0 ${r * 1.25}L${r * 1.2} ${-r * 0.9}H${-r * 1.2}Z`,
  6: (r) => {
    const a = r * 1.2;
    const b = r * 0.45;
    return `M${-b} ${-a}H${b}V${-b}H${a}V${b}H${b}V${a}H${-b}V${b}H${-a}V${-b}H${-b}Z`;
  },
};

type SeriesShapeProps = { slot: SeriesSlot; x: number; y: number; r?: number; ring?: boolean };

/** A series is known by its shape as well as by its color. */
export function SeriesShape({ slot, x, y, r = 4, ring }: SeriesShapeProps) {
  const shape = SHAPES[slot](r);
  return (
    <g transform={`translate(${x} ${y})`} data-series={slot}>
      {ring && <path d={shape} className={css.ring} />}
      <path d={shape} className={css.fill[slot]} />
    </g>
  );
}

export function SeriesMark({ slot, className }: { slot: SeriesSlot; className?: string }) {
  return (
    <svg className={className} width="12" height="12" viewBox="-6 -6 12 12" aria-hidden>
      <SeriesShape slot={slot} x={0} y={0} />
    </svg>
  );
}

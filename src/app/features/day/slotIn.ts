import type { Gap } from './dayPlan';

const MINUTE = 60_000;
const QUARTER = 15 * MINUTE;
const HOUR = 60 * MINUTE;

/** An hour from the next quarter, or what the free time allows. */
export const slotIn = ({ from, to }: Gap): Gap => {
  const start = Math.min(Math.ceil(from / QUARTER) * QUARTER, to - QUARTER);
  return { from: start, to: Math.min(start + HOUR, to) };
};

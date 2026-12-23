import type { EventOnDay } from '../calendar/agendaDays';

const MINUTE = 60_000;
/** Free time is offered inside these hours. */
const DAY_ENDS_AT = 18;
export const SHORTEST_GAP = 45 * MINUTE;
/** What is this close is shown larger, with what to do about it. */
const SOON = 60 * MINUTE;

export type TimedItem = EventOnDay & { from: number; to: number };
export type Gap = { from: number; to: number };
export type DayRow = { kind: 'item'; item: TimedItem; next: boolean } | ({ kind: 'gap' } & Gap);

export type DayPlan = {
  /** Takes the whole day. */
  whole: EventOnDay[];
  /** Over by now. */
  earlier: TimedItem[];
  /** Going on and still to come, with the free time between them. */
  rows: DayRow[];
  longest?: Gap;
};

/** Takes no time: a reminder or a message that will be sent. */
export const isMoment = ({ from, to }: Gap): boolean => from === to;

const isBusy = (item: TimedItem): boolean => !isMoment(item) && !item.event.free;

const hourOf = (day: number, hour: number): number => new Date(day).setHours(hour, 0, 0, 0);

const nextFive = (ts: number): number => Math.ceil(ts / (5 * MINUTE)) * 5 * MINUTE;

/** What is left of today: what comes next, and where there is time. */
export const planDay = (events: EventOnDay[], now: number): DayPlan => {
  const midnight = hourOf(now, 0);
  const tomorrow = hourOf(now, 24);
  const whole = events.filter(({ from, to }) => from === undefined && to === undefined);
  const timed = events
    .filter((item) => !whole.includes(item))
    .map((item) => {
      const from = item.from ?? midnight;
      return { ...item, from, to: Math.max(from, item.to ?? tomorrow) };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const isOver = (item: TimedItem) => (isMoment(item) ? item.from < now : item.to <= now);
  const earlier = timed.filter(isOver);
  const left = timed.filter((item) => !isOver(item));

  const next =
    left.find((item) => isBusy(item) && item.from > now && item.from - now <= SOON) ??
    left.find((item) => isBusy(item) && item.from <= now);

  const end = hourOf(now, DAY_ENDS_AT);
  const gaps: Gap[] = [];
  let cursor = nextFive(now);
  const free = (until: number) => {
    const to = Math.min(until, end);
    if (to - cursor >= SHORTEST_GAP) gaps.push({ from: cursor, to });
  };
  left.filter(isBusy).forEach((item) => {
    free(item.from);
    cursor = Math.max(cursor, item.to);
  });
  free(end);

  const rows: DayRow[] = [
    ...left.map((item) => ({ kind: 'item' as const, item, next: item === next })),
    ...gaps.map((gap) => ({ kind: 'gap' as const, ...gap })),
  ].sort((a, b) => {
    const start = (row: DayRow) => (row.kind === 'item' ? row.item.from : row.from);
    // Free time comes before what is inside or right after it.
    return start(a) - start(b) || (a.kind === 'gap' ? -1 : 0) - (b.kind === 'gap' ? -1 : 0);
  });
  const longest = gaps.reduce<Gap | undefined>(
    (best, gap) => (!best || gap.to - gap.from > best.to - best.from ? gap : best),
    undefined
  );
  return { whole, earlier, rows, longest };
};

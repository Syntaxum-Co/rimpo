import { DAYS, Day } from './scheduleData';

// 5 January 2026 was a Monday.
const dayDate = (day: Day) => new Date(2026, 0, 5 + DAYS.indexOf(day));

export const dayName = (day: Day, language: string, weekday: 'short' | 'long'): string =>
  // Some languages end the short names with a period, which only gets in the way in a list.
  new Intl.DateTimeFormat(language, { weekday }).format(dayDate(day)).replace(/\.$/, '');

/** The days of the week from `first`, where 0 is Sunday as in `Date`. */
export const weekFrom = (first: number): Day[] =>
  DAYS.map((_, index) => DAYS[(first + 6 + index) % 7]);

/** "Mon–Fri", or "Mon, Wed" when they don't follow each other. */
export const formatDays = (days: Day[], language: string, everyDay: string): string => {
  if (days.length === DAYS.length) return everyDay;
  const name = (day: Day) => dayName(day, language, 'short');
  const places = days.map((day) => DAYS.indexOf(day)).sort((a, b) => a - b);
  const last = places[places.length - 1];
  if (places.length > 2 && last - places[0] === places.length - 1) {
    return `${name(DAYS[places[0]])}–${name(DAYS[last])}`;
  }
  return places.map((place) => name(DAYS[place])).join(', ');
};

export const readTime = (time: string): [hour: number, minute: number] => {
  const [hour, minute] = time.split(':').map(Number);
  return [hour, minute];
};

export const writeTime = (hour: number, minute: number): string =>
  [hour, minute].map((part) => String(part).padStart(2, '0')).join(':');

export const formatTime = (time: string, language: string, hour24Clock: boolean): string =>
  new Intl.DateTimeFormat(language, {
    hour: hour24Clock ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: hour24Clock ? 'h23' : 'h12',
  }).format(new Date(2026, 0, 5, ...readTime(time)));

/** "1 hour", in the person's language. */
export const formatDuration = (minutes: number, language: string): string => {
  const hours = minutes >= 60;
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: hours ? 'hour' : 'minute',
    unitDisplay: 'long',
  }).format(hours ? minutes / 60 : minutes);
};

export const ownTimeZone = (): string =>
  new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const offset = (zone: string): string | undefined => {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts()
      .find(({ type }) => type === 'timeZoneName')?.value;
  } catch {
    // A zone this device doesn't know.
    return undefined;
  }
};

const city = (zone: string): string => zone.slice(zone.lastIndexOf('/') + 1).replace(/_/g, ' ');

/** "Sao Paulo · GMT-3": a time zone as people know it. */
export const formatZone = (zone: string): string =>
  zone === 'UTC' ? zone : [city(zone), offset(zone)].filter(Boolean).join(' · ');

/** The time zones to choose from, the person's own first. */
export const timeZones = (): string[] => {
  const known: string[] =
    (Intl as { supportedValuesOf?: (key: 'timeZone') => string[] }).supportedValuesOf?.(
      'timeZone'
    ) ?? [];
  const others = known.filter((zone) => zone.includes('/'));
  others.sort((a, b) => city(a).localeCompare(city(b)));
  return Array.from(new Set([ownTimeZone(), 'UTC', ...others]));
};

const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/_/g, ' ').toLowerCase();

export const findZones = (zones: string[], query: string): string[] => {
  const wanted = plain(query.trim());
  return wanted ? zones.filter((zone) => plain(formatZone(zone) + zone).includes(wanted)) : zones;
};

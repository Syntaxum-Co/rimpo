import type { CalendarDate } from '../tasks/taskContent';
import { cleanTitle } from '../tasks/taskContent';
import { addDays, daysBetween } from '../tasks/taskDates';

export type QuickRoom = { roomId: string; name: string };
export type QuickTask = { title: string; due?: CalendarDate; room?: QuickRoom };

/** Small words before a day that go away with it: "by Friday", "na sexta". */
const BEFORE_A_DAY: Record<string, string[]> = {
  en: ['on', 'by', 'due', 'until', 'for'],
  pt: ['na', 'no', 'em', 'até', 'para', 'pra', 'dia'],
  es: ['el', 'para', 'hasta', 'día'],
  fr: ['le', 'pour', 'avant', "jusqu'à"],
  de: ['am', 'bis', 'für', 'zum'],
  it: ['il', 'entro', 'per', 'di'],
  ru: ['в', 'во', 'до', 'к', 'на'],
  et: [],
};
/** Languages that write a day's name in more than one form: "пятница, пятницу". */
const DECLINED = ['ru', 'et'];
/** Languages without spaces between words. */
const UNSPACED = ['ja', 'zh'];

const base = (language: string) => language.toLowerCase().split('-')[0];
const plain = (text: string) =>
  text
    .toLocaleLowerCase()
    .replace(/[.,;:]+$/, '')
    .trim();

/** The next day with this name, never today itself. */
const nextWeekday = (today: CalendarDate, weekday: number): CalendarDate => {
  const current = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (weekday - current + 7) % 7 || 7);
};

// 4 January 2026 was a Sunday.
const weekdayNames = (language: string): string[] => {
  const format = new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, day) => plain(format.format(Date.UTC(2026, 0, 4 + day))));
};

const isWeekday = (word: string, name: string, language: string): boolean => {
  if (word === name) return true;
  // "sexta-feira" is also "sexta".
  if (name.includes('-') && word === name.split('-')[0]) return true;
  if (!DECLINED.includes(base(language)) || name.length < 5) return false;
  return word.startsWith(name.slice(0, -1)) && word.length <= name.length + 2;
};

/** "24/12" or "24.12.2026", in the order the language writes them. The next one to come. */
const writtenDate = (
  word: string,
  today: CalendarDate,
  language: string
): CalendarDate | undefined => {
  const match = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?\.?$/.exec(word);
  if (!match) return undefined;
  const order = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'numeric' })
    .formatToParts(0)
    .filter(({ type }) => type === 'day' || type === 'month');
  const monthFirst = order[0]?.type === 'month';
  const [month, day] = monthFirst ? [match[1], match[2]] : [match[2], match[1]];
  const make = (year: number): CalendarDate | undefined => {
    const written = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const date = new Date(`${written}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(written)
      ? written
      : undefined;
  };
  if (match[3]) return make(match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]));
  const year = Number(today.slice(0, 4));
  const found = make(year);
  return found && daysBetween(today, found) < 0 ? make(year + 1) : found;
};

type Words = { today: string; tomorrow: string };
type Options = { today: CalendarDate; language: string; words: Words; rooms: QuickRoom[] };

const unaccented = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/** `#lan` for "Lançamento", where only one room's name starts so. */
const takeShortName = (text: string, rooms: QuickRoom[]): { text: string; room?: QuickRoom } => {
  const match = /(^|\s)#([\p{L}\p{N}_-]{3,})(?=\s|$)/u.exec(text);
  if (!match) return { text };
  const start = unaccented(match[2]);
  const [room, ...others] = rooms.filter(({ name }) => unaccented(name).startsWith(start));
  if (!room || others.length > 0) return { text };
  return { text: text.replace(match[0], ' '), room };
};

/** A room named after `#`. The longest name wins, as names may have spaces. */
const takeRoom = (text: string, rooms: QuickRoom[]): { text: string; room?: QuickRoom } => {
  const lower = text.toLocaleLowerCase();
  let found: { at: number; room: QuickRoom } | undefined;
  rooms.forEach((room) => {
    const tag = `#${room.name.toLocaleLowerCase()}`;
    if (!room.name || (found && found.room.name.length >= room.name.length)) return;
    for (let at = lower.indexOf(tag); at >= 0; at = lower.indexOf(tag, at + 1)) {
      const before = lower[at - 1];
      const after = lower[at + tag.length];
      if ((!before || /\s/.test(before)) && (!after || !/[\p{L}\p{N}_-]/u.test(after))) {
        found = { at, room };
        return;
      }
    }
  });
  if (!found) return takeShortName(text, rooms);
  const { at, room } = found;
  return { text: `${text.slice(0, at)} ${text.slice(at + room.name.length + 1)}`, room };
};

/**
 * Reads "Send the report Friday #marketing". A day counts only where the text starts or ends,
 * so one that is part of the task ("Monday's report for Ana") stays in it.
 */
export const parseQuickAdd = (input: string, options: Options): QuickTask => {
  const { today, language, words, rooms } = options;
  const { text, room } = takeRoom(input, rooms);
  const done = (title: string, due?: CalendarDate): QuickTask => ({
    title: cleanTitle(title),
    ...(due && { due }),
    ...(room && { room }),
  });
  const names = weekdayNames(language);
  const relative: [string, CalendarDate][] = [
    [plain(words.today), today],
    [plain(words.tomorrow), addDays(today, 1)],
  ];

  if (UNSPACED.includes(base(language))) {
    const trimmed = text.trim();
    const all: [string, CalendarDate][] = [
      ...relative,
      ...names.map((name, day): [string, CalendarDate] => [name, nextWeekday(today, day)]),
    ];
    const hit = all.find(([name]) => trimmed.startsWith(name) || trimmed.endsWith(name));
    if (hit) {
      const [name, due] = hit;
      const rest = trimmed.startsWith(name)
        ? trimmed.slice(name.length).replace(/^[、,\sにまでの]+/, '')
        : trimmed.slice(0, -name.length);
      if (rest.trim()) return done(rest, due);
    }
  }

  const list = text.trim().split(/\s+/).filter(Boolean);
  const dayOf = (word: string): CalendarDate | undefined => {
    const clean = plain(word);
    const known = relative.find(([name]) => name === clean);
    if (known) return known[1];
    const weekday = names.findIndex((name) => isWeekday(clean, name, language));
    return weekday >= 0 ? nextWeekday(today, weekday) : writtenDate(word, today, language);
  };
  const small = BEFORE_A_DAY[base(language)] ?? [];
  const last = list.length - 1;
  const atEnd = last > 0 ? dayOf(list[last]) : undefined;
  if (atEnd) {
    const rest = list.slice(0, last);
    while (rest.length > 1 && small.includes(plain(rest[rest.length - 1]))) rest.pop();
    return done(rest.join(' '), atEnd);
  }
  const lead = last > 1 && small.includes(plain(list[0])) ? 1 : 0;
  const atStart = last > lead ? dayOf(list[lead]) : undefined;
  if (atStart) return done(list.slice(lead + 1).join(' '), atStart);
  return done(list.join(' '));
};

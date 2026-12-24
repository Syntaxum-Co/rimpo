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

/** A room's name being typed after `#`, as `@` does for people in a message. */
export type RoomToken = { at: number; query: string };

export const roomTokenAt = (text: string, caret: number): RoomToken | undefined => {
  const match = /(?:^|\s)[#＃]((?:[^\s#＃][^#＃]{0,60})?)$/.exec(text.slice(0, caret));
  return match ? { at: caret - match[1].length - 1, query: match[1] } : undefined;
};

/** The text without the token, and where typing goes on. */
export const cutRoomToken = (
  text: string,
  { at }: RoomToken,
  caret: number
): { text: string; caret: number } => ({
  text: text.slice(0, at) + text.slice(caret).trimStart(),
  caret: at,
});

/** Rooms for what was typed: those whose name starts so, then a word of it, then the rest. */
export const matchRooms = (rooms: QuickRoom[], query: string): QuickRoom[] => {
  const typed = unaccented(query.trim());
  const rank = (room: QuickRoom): number => {
    const name = unaccented(room.name);
    if (name === typed) return 0;
    if (name.startsWith(typed)) return 1;
    if (name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(typed))) return 2;
    return name.includes(typed) ? 3 : 4;
  };
  return rooms
    .map((room) => ({ room, place: rank(room) }))
    .filter(({ place }) => place < 4)
    .sort((a, b) => a.place - b.place)
    .map(({ room }) => room);
};

/** The name was typed whole and only one room has it, so there is nothing left to choose. */
export const isWholeName = ([first, second]: QuickRoom[], query: string): boolean => {
  const typed = unaccented(query.trim());
  return (
    !!first && unaccented(first.name) === typed && (!second || unaccented(second.name) !== typed)
  );
};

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
  // "Segunda via da conta" is a second copy, and "Segunda ligar para Ana" is a Monday.
  const ordinal =
    lead === 0 &&
    base(language) === 'pt' &&
    /^(segunda|terca|quarta|quinta|sexta)$/.test(plain(list[0] ?? '')) &&
    !/[aeio]r$/.test(plain(list[1] ?? ''));
  const atStart = last > lead && !ordinal ? dayOf(list[lead]) : undefined;
  if (atStart) return done(list.slice(lead + 1).join(' '), atStart);
  return done(list.join(' '));
};

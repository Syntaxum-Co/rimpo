import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from './quickAddText';

// A Thursday.
const today = '2026-12-24';
const rooms = [
  { roomId: '!m', name: 'Marketing' },
  { roomId: '!mb', name: 'Marketing Brasil' },
  { roomId: '!d', name: 'design' },
];
const WORDS: Record<string, [string, string]> = {
  en: ['Today', 'Tomorrow'],
  'pt-BR': ['Hoje', 'Amanhã'],
  ru: ['Сегодня', 'Завтра'],
  et: ['Täna', 'Homme'],
  ja: ['今日', '明日'],
  'zh-CN': ['今天', '明天'],
  ko: ['오늘', '내일'],
  de: ['Heute', 'Morgen'],
};
const read = (text: string, language = 'en') => {
  const { title, due, room } = parseQuickAdd(text, {
    today,
    language,
    words: { today: WORDS[language][0], tomorrow: WORDS[language][1] },
    rooms,
  });
  return [title, due, room?.roomId];
};

describe('parseQuickAdd', () => {
  it('leaves a plain sentence as it is', () => {
    expect(read('  Call  Ana ')).toEqual(['Call Ana', undefined, undefined]);
    expect(read('Tomorrow')).toEqual(['Tomorrow', undefined, undefined]);
    expect(read('')).toEqual(['', undefined, undefined]);
  });

  it('reads a day at the end or the start, with the small word before it', () => {
    expect(read('Send the report by Friday')).toEqual(['Send the report', '2026-12-25', undefined]);
    expect(read('tomorrow call Ana')).toEqual(['call Ana', '2026-12-25', undefined]);
    expect(read('Thursday call Ana')).toEqual(['call Ana', '2026-12-31', undefined]);
  });

  it('leaves a day in the middle, which is part of the task', () => {
    expect(read('Plan the Monday meeting')).toEqual([
      'Plan the Monday meeting',
      undefined,
      undefined,
    ]);
  });

  it('reads the room, whose name may have spaces, anywhere', () => {
    expect(read('Review #marketing brasil today')).toEqual(['Review', today, '!mb']);
    expect(read('Review the banner today #design')).toEqual(['Review the banner', today, '!d']);
    expect(read('Fix #designer')).toEqual(['Fix #designer', undefined, undefined]);
    expect(read('Review the banner tomorrow #desi')[2]).toBe('!d');
    expect(read('Fix #12')).toEqual(['Fix #12', undefined, undefined]);
  });

  it('reads written dates in the order of the language', () => {
    expect(read('Pay 1/5')).toEqual(['Pay', '2027-01-05', undefined]);
    expect(read('Pagar 5/1', 'pt-BR')).toEqual(['Pagar', '2027-01-05', undefined]);
    expect(read('Pagar 30/12', 'pt-BR')).toEqual(['Pagar', '2026-12-30', undefined]);
    expect(read('Pagar 31/02', 'pt-BR')).toEqual(['Pagar 31/02', undefined, undefined]);
    expect(read('Zahlen 30.12.', 'de')).toEqual(['Zahlen', '2026-12-30', undefined]);
  });

  it('reads other languages', () => {
    expect(read('Entregar o relatório até sexta', 'pt-BR')).toEqual([
      'Entregar o relatório',
      '2026-12-25',
      undefined,
    ]);
    expect(read('Reunir na segunda-feira', 'pt-BR')).toEqual(['Reunir', '2026-12-28', undefined]);
    expect(read('Отправить отчёт в пятницу', 'ru')).toEqual([
      'Отправить отчёт',
      '2026-12-25',
      undefined,
    ]);
    expect(read('Saada aruanne reedeks', 'et')).toEqual(['Saada aruanne', '2026-12-25', undefined]);
    expect(read('明日レポートを送る', 'ja')).toEqual(['レポートを送る', '2026-12-25', undefined]);
    expect(read('发送报告 星期五', 'zh-CN')).toEqual(['发送报告', '2026-12-25', undefined]);
    expect(read('보고서 보내기 금요일', 'ko')).toEqual(['보고서 보내기', '2026-12-25', undefined]);
  });
});

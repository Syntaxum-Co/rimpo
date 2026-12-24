import { describe, expect, it } from 'vitest';
import { cutRoomToken, isWholeName, matchRooms, parseQuickAdd, roomTokenAt } from './quickAddText';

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
    expect(read('Segunda via da conta', 'pt-BR')).toEqual([
      'Segunda via da conta',
      undefined,
      undefined,
    ]);
    expect(read('Segunda ligar para Ana', 'pt-BR')).toEqual([
      'ligar para Ana',
      '2026-12-28',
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

describe('roomTokenAt', () => {
  const at = (text: string, caret = text.length) => roomTokenAt(text, caret);

  it('finds the name being typed after a #, spaces included', () => {
    expect(at('#')).toEqual({ at: 0, query: '' });
    expect(at('Call Ana #mar')).toEqual({ at: 9, query: 'mar' });
    expect(at('Call Ana #marketing br')).toEqual({ at: 9, query: 'marketing br' });
    expect(at('Call #mar tomorrow', 9)).toEqual({ at: 5, query: 'mar' });
    expect(at('電話 ＃')).toEqual({ at: 3, query: '' });
  });

  it('leaves other uses of # alone', () => {
    expect(at('C#')).toBeUndefined();
    expect(at('Call # ')).toBeUndefined();
    expect(at('Call Ana')).toBeUndefined();
    expect(at('Call #mar', 4)).toBeUndefined();
  });

  it('goes away with the choice, and typing goes on in its place', () => {
    const text = 'Call Ana #mar tomorrow';
    expect(cutRoomToken(text, { at: 9, query: 'mar' }, 13)).toEqual({
      text: 'Call Ana tomorrow',
      caret: 9,
    });
  });
});

describe('matchRooms', () => {
  const all = ['Lançamento', 'Time de vendas', 'Vendas', 'Clientes'].map((name) => ({
    roomId: `!${name}`,
    name,
  }));
  const names = (query: string) => matchRooms(all, query).map(({ name }) => name);

  it('ignores case and accents, and puts the closest name first', () => {
    expect(names('')).toEqual(all.map(({ name }) => name));
    expect(names('LANCA')).toEqual(['Lançamento']);
    expect(names('vend')).toEqual(['Vendas', 'Time de vendas']);
    expect(names('time de v')).toEqual(['Time de vendas']);
    expect(names('ente')).toEqual(['Clientes']);
    expect(names('zzz')).toEqual([]);
  });

  it('knows when there is nothing left to choose', () => {
    expect(isWholeName(matchRooms(all, 'vendas'), 'vendas')).toBe(true);
    expect(isWholeName(matchRooms(all, 'vend'), 'vend')).toBe(false);
    const twins = [all[2], { roomId: '!other', name: 'vendas' }];
    expect(isWholeName(matchRooms(twins, 'vendas'), 'vendas')).toBe(false);
  });
});

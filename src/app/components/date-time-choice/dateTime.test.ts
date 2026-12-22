import { describe, expect, it } from 'vitest';
import { addMonths, atTime, formatWhen, getPresets, monthCells } from './dateTime';

const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();

describe('suggested times', () => {
  it('offers the hour, the evening, tomorrow and Monday', () => {
    // Tuesday, 22 December 2026.
    expect(getPresets(at(22, 10, 30) + 15_000)).toEqual([
      { id: 'in_one_hour', ts: at(22, 11, 31) },
      { id: 'this_evening', ts: at(22, 18) },
      { id: 'tomorrow_morning', ts: at(23, 9) },
      { id: 'monday_morning', ts: at(28, 9) },
    ]);
  });

  it('leaves out the evening when it is over, and Monday when it is tomorrow', () => {
    expect(getPresets(at(27, 17, 30)).map(({ id }) => id)).toEqual([
      'in_one_hour',
      'tomorrow_morning',
    ]);
    expect(getPresets(at(28, 8))[3]).toEqual({
      id: 'monday_morning',
      ts: new Date(2027, 0, 4, 9).getTime(),
    });
  });

  it('leaves out what the limit does not allow', () => {
    expect(getPresets(at(22, 10), at(22, 20)).map(({ id }) => id)).toEqual([
      'in_one_hour',
      'this_evening',
    ]);
  });
});

describe('calendar', () => {
  it('starts the month on the right weekday', () => {
    // 1 December 2026 is a Tuesday.
    expect(monthCells(at(22, 10), 1).findIndex(Boolean)).toBe(1);
    expect(monthCells(at(22, 10), 0).findIndex(Boolean)).toBe(2);
    expect(monthCells(at(22, 10), 1).filter(Boolean)).toHaveLength(31);
  });

  it('crosses the end of the year', () => {
    expect(new Date(addMonths(at(31, 10), 1))).toEqual(new Date(2027, 0, 1));
    expect(new Date(atTime(at(31, 23), 7, 5))).toEqual(new Date(2026, 11, 31, 7, 5));
  });
});

describe('when', () => {
  it('names today and tomorrow, and says the year only when it changes', () => {
    const now = at(22, 10);
    expect(formatWhen(at(22, 18), 'en', true, now)).toBe('Today, 18:00');
    expect(formatWhen(at(23, 9), 'pt-BR', true, now)).toBe('Amanhã, 09:00');
    expect(formatWhen(at(28, 0), 'en', true, now)).toBe('Mon, Dec 28, 00:00');
    expect(formatWhen(new Date(2027, 0, 4, 9).getTime(), 'en', true, now)).toContain('2027');
  });

  it('follows the 12-hour clock', () => {
    expect(formatWhen(at(22, 18), 'en', false, at(22, 10))).toMatch(/^Today, 6:00\sPM$/);
  });
});

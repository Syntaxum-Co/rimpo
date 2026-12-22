import dayjs from 'dayjs';
import 'dayjs/locale/de';
import 'dayjs/locale/ja';
import 'dayjs/locale/ko';
import { afterEach, describe, expect, it } from 'vitest';
import { timeDayMonthYear, timeDayMonYear, timeHourMinute } from './time';

const TS = new Date(2026, 11, 22, 15, 56).getTime();

afterEach(() => {
  dayjs.locale('en');
});

describe('dates and times in the interface language', () => {
  it('keeps the order of English and German', () => {
    expect(timeHourMinute(TS, false)).toBe('3:56 PM');
    expect(timeDayMonYear(TS, 'D MMM YYYY')).toBe('22 Dec 2026');
    dayjs.locale('de');
    expect(timeDayMonthYear(TS)).toBe('22 Dezember 2026');
  });

  it('puts the year and the time of day first in Korean and Japanese', () => {
    dayjs.locale('ko');
    expect(timeHourMinute(TS, false)).toBe('오후 3:56');
    expect(timeDayMonthYear(TS)).toBe('2026년 12월 22일');
    dayjs.locale('ja');
    expect(timeHourMinute(TS, true)).toBe('15:56');
    expect(timeDayMonYear(TS, 'D MMM YYYY')).toBe('2026年12月22日');
  });

  it('leaves a format someone chose as it is', () => {
    dayjs.locale('ko');
    expect(timeDayMonYear(TS, 'DD/MM/YYYY')).toBe('22/12/2026');
  });
});

import { describe, expect, it } from 'vitest';
import { addDays, calendarDay, daysBetween, formatDay, nextMonday, taskGroup } from './taskDates';

describe('calendar days', () => {
  it('uses the day where the reader is', () => {
    expect(calendarDay(new Date(2026, 11, 24, 23, 59).getTime())).toBe('2026-12-24');
    expect(calendarDay(new Date(2026, 0, 1, 0, 0).getTime())).toBe('2026-01-01');
  });

  it('counts across months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });

  it('takes the Monday after today for next week', () => {
    expect(nextMonday('2026-12-22')).toBe('2026-12-28');
    expect(nextMonday('2026-12-27')).toBe('2026-12-28');
    expect(nextMonday('2026-12-28')).toBe('2027-01-04');
  });

  it('writes the same day in every time zone, with the year when it is another', () => {
    expect(formatDay('2026-12-24', 'en', '2026-12-22')).toBe('Thu, Dec 24');
    expect(formatDay('2027-01-04', 'en', '2026-12-22')).toContain('2027');
    expect(formatDay('2026-12-24', 'en', '2026-12-22', 'long')).toBe('Thursday, December 24, 2026');
  });
});

describe('taskGroup', () => {
  it.each([
    [undefined, 'none'],
    ['2026-12-21', 'overdue'],
    ['2026-12-22', 'today'],
    ['2026-12-23', 'week'],
    ['2026-12-29', 'week'],
    ['2026-12-30', 'later'],
  ])('puts %s in %s', (due, group) => {
    expect(taskGroup(due, '2026-12-22')).toBe(group);
  });
});

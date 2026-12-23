import { describe, expect, it } from 'vitest';
import { asSent, isComplete, NewSchedule, Schedule, scheduleState } from './scheduleData';
import {
  findZones,
  formatDays,
  formatDuration,
  formatTime,
  formatZone,
  ownTimeZone,
  timeZones,
  weekFrom,
  writeTime,
} from './scheduleTimes';

describe('the words for when a schedule runs', () => {
  it('shortens days that follow each other', () => {
    expect(formatDays(['mon', 'tue', 'wed', 'thu', 'fri'], 'en', 'Every day')).toBe('Mon–Fri');
    expect(formatDays(['mon', 'tue', 'wed'], 'pt-BR', '')).toBe('seg–qua');
    expect(formatDays(['sat', 'sun'], 'en', 'Every day')).toBe('Sat, Sun');
    expect(formatDays(['fri', 'mon', 'wed'], 'en', 'Every day')).toBe('Mon, Wed, Fri');
    expect(formatDays(weekFrom(1), 'en', 'Every day')).toBe('Every day');
  });

  it('starts the week where the language does', () => {
    expect(weekFrom(0)[0]).toBe('sun');
    expect(weekFrom(1)[0]).toBe('mon');
    expect(weekFrom(6)).toEqual(['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']);
  });

  it('writes times for the Gateway and for people', () => {
    expect(writeTime(9, 5)).toBe('09:05');
    expect(formatTime('21:05', 'en', true)).toBe('21:05');
    expect(formatTime('21:05', 'en', false)).toMatch(/^9:05\sPM$/);
    expect(formatDuration(30, 'en')).toBe('30 minutes');
    expect(formatDuration(120, 'pt-BR')).toBe('2 horas');
  });
});

describe('time zones', () => {
  it('offers the own zone first, and each one once', () => {
    const zones = timeZones();
    expect(zones[0]).toBe(ownTimeZone());
    expect(new Set(zones).size).toBe(zones.length);
    expect(zones).toContain('America/Sao_Paulo');
  });

  it('finds a zone by its city as people type it', () => {
    expect(findZones(timeZones(), ' são paulo')).toEqual(['America/Sao_Paulo']);
    expect(formatZone('America/Sao_Paulo')).toBe('Sao Paulo · GMT-3');
    expect(formatZone('Not/A_Zone')).toBe('A Zone');
  });
});

describe('a schedule', () => {
  const draft: NewSchedule = {
    name: 'Standup',
    room_id: '!a:test',
    agent_id: 'helper',
    does: 'standup',
    days: ['mon'],
    time: '09:00',
    time_zone: 'UTC',
    language: 'en',
    instructions: 'typed before',
    question: 'What next?',
    people: ['@a:test'],
    answer_minutes: 60,
  };

  it('is sent without what belongs to the other kind', () => {
    expect(asSent(draft).instructions).toBe('');
    expect(asSent({ ...draft, does: 'run' })).toMatchObject({ question: '', people: [] });
  });

  it('needs a name, a room, a day and its text', () => {
    expect(isComplete(draft)).toBe(true);
    expect(isComplete({ ...draft, days: [] })).toBe(false);
    expect(isComplete({ ...draft, question: ' ' })).toBe(false);
    expect(isComplete({ ...draft, room_id: '' })).toBe(false);
  });

  it('says that it failed only when it did', () => {
    const schedule = { ...draft, problem: null, paused_at: null } as unknown as Schedule;
    expect(scheduleState(schedule)).toBeUndefined();
    expect(scheduleState({ ...schedule, problem: 'missed' })).toBe('Schedules.last_skipped');
    expect(scheduleState({ ...schedule, problem: 'something new' })).toBe('Schedules.last_failed');
    expect(scheduleState({ ...schedule, problem: 'failed', paused_at: 'x' })).toBe(
      'Schedules.paused'
    );
  });
});

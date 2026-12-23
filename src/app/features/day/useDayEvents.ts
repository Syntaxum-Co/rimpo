import { useMemo } from 'react';
import { useAgenda } from '../calendar/useCalendars';
import type { CalendarDate } from '../tasks/taskContent';
import { useMyTasks } from '../tasks/useMyTasks';
import { useOwnEvents } from './useOwnEvents';

/** All there is on some days: what the person made here and what their calendars have. */
export const useDayEvents = (first: CalendarDate, last: CalendarDate) => {
  const agenda = useAgenda(first, last);
  const own = useOwnEvents(first, last);
  const { answer } = agenda;
  const events = useMemo(() => [...own, ...(answer?.events ?? [])], [own, answer]);
  return { ...agenda, events };
};

/** How many of the person's open tasks are due each day. */
export const useTaskCounts = (): ReadonlyMap<CalendarDate, number> => {
  const { groups } = useMyTasks();
  const days = groups.flatMap(({ tasks }) => tasks.flatMap(({ state }) => state.due ?? []));
  const key = days.join(' ');
  return useMemo(() => {
    const counts = new Map<CalendarDate, number>();
    key.split(' ').forEach((day) => day && counts.set(day, (counts.get(day) ?? 0) + 1));
    return counts;
  }, [key]);
};

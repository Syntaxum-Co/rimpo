import { atom, useSetAtom } from 'jotai';
import { useCallback, useMemo } from 'react';
import type { CalendarEvent } from '../calendar/calendarApi';
import type { CalendarDate } from '../tasks/taskContent';
import type { TaskRef } from '../tasks/taskIndex';
import type { EventRef } from './accountList';

export type AppointmentDraft = {
  start: number;
  end: number;
  title?: string;
  room?: string;
  /** The appointment being changed; a new one without it. */
  ref?: EventRef;
  /** What it was before the form changed anything. */
  was?: Pick<AppointmentDraft, 'start' | 'end' | 'title' | 'room'>;
};

/** Sheets on phones and dialogs on the desktop. One may open on top of another. */
export type DayLayer =
  /** The phone's green button. */
  | { kind: 'create' }
  | { kind: 'new_task'; text?: string; due?: CalendarDate }
  | { kind: 'task'; task: TaskRef }
  | { kind: 'owner'; task: TaskRef }
  | { kind: 'due'; task: TaskRef }
  /** Any other day, from a calendar. */
  | { kind: 'due_date'; task: TaskRef }
  | { kind: 'slot'; task: TaskRef }
  /** Free time looking for a task. */
  | { kind: 'reserve'; from: number; to: number }
  | { kind: 'appointment'; draft: AppointmentDraft }
  /** The day of the appointment in the layer under it. */
  | { kind: 'appointment_day'; draft: AppointmentDraft }
  | { kind: 'event'; event: CalendarEvent };

export const dayLayersAtom = atom<DayLayer[]>([]);

export const useDayLayers = () => {
  const set = useSetAtom(dayLayersAtom);
  /** Opens one layer, in place of any that is open. */
  const open = useCallback((layer: DayLayer) => set([layer]), [set]);
  /** Opens one on top, so back returns to the one under it. */
  const push = useCallback((layer: DayLayer) => set((all) => [...all, layer]), [set]);
  /** Puts the open one in another state. */
  const replace = useCallback(
    (layer: DayLayer) => set((all) => [...all.slice(0, -1), layer]),
    [set]
  );
  const back = useCallback(() => set((all) => all.slice(0, -1)), [set]);
  const close = useCallback(() => set([]), [set]);
  return useMemo(() => ({ open, push, replace, back, close }), [open, push, replace, back, close]);
};

export type DayToast = {
  id: number;
  text: string;
  /** Takes back what was just done, or what `label` says. */
  undo?: () => void;
  label?: string;
};
export const dayToastAtom = atom<DayToast | undefined>(undefined);

let toasts = 0;
/** Says what was just done, with a way to take it back. */
export const useDayToast = () => {
  const set = useSetAtom(dayToastAtom);
  return useCallback(
    (text: string, undo?: () => void, label?: string) => {
      toasts += 1;
      set({ id: toasts, text, undo, label });
    },
    [set]
  );
};

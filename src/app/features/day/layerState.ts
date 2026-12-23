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
};

/** Sheets on phones and dialogs on the desktop. One may open on top of another. */
export type DayLayer =
  /** The phone's green button. */
  | { kind: 'create' }
  | { kind: 'new_task'; text?: string; due?: CalendarDate }
  | { kind: 'task'; task: TaskRef }
  | { kind: 'owner'; task: TaskRef }
  | { kind: 'due'; task: TaskRef }
  | { kind: 'slot'; task: TaskRef }
  /** Free time looking for a task. */
  | { kind: 'reserve'; from: number; to: number }
  | { kind: 'appointment'; draft: AppointmentDraft }
  | { kind: 'event'; event: CalendarEvent };

export const dayLayersAtom = atom<DayLayer[]>([]);

export const useDayLayers = () => {
  const set = useSetAtom(dayLayersAtom);
  /** Opens one layer, in place of any that is open. */
  const open = useCallback((layer: DayLayer) => set([layer]), [set]);
  /** Opens one on top, so back returns to the one under it. */
  const push = useCallback((layer: DayLayer) => set((all) => [...all, layer]), [set]);
  const back = useCallback(() => set((all) => all.slice(0, -1)), [set]);
  const close = useCallback(() => set([]), [set]);
  return useMemo(() => ({ open, push, back, close }), [open, push, back, close]);
};

export type DayToast = {
  id: number;
  text: string;
  /** Takes back what was just done. */
  undo?: () => void;
};
export const dayToastAtom = atom<DayToast | undefined>(undefined);

let toasts = 0;
/** Says what was just done, with a way to take it back. */
export const useDayToast = () => {
  const set = useSetAtom(dayToastAtom);
  return useCallback(
    (text: string, undo?: () => void) => {
      toasts += 1;
      set({ id: toasts, text, undo });
    },
    [set]
  );
};

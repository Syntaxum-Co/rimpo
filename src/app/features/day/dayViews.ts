import { matchPath } from 'react-router-dom';
import type { IconSrc } from 'folds';
import { Icons } from '../../icons';
import {
  DAY_AGENDA_PATH,
  DAY_NOTE_PATH,
  DAY_NOTES_PATH,
  DAY_SAVED_PATH,
  DAY_TASKS_PATH,
} from '../../pages/paths';
import {
  getDayAgendaPath,
  getDayNotesPath,
  getDayPath,
  getDaySavedPath,
  getDayTasksPath,
} from '../../pages/pathUtils';

export type DayView = 'today' | 'tasks' | 'agenda' | 'notes' | 'saved';

type DayViewEntry = { view: DayView; path: string; icon: IconSrc; label: string; short?: string };

// Labels are translation keys.
export const DAY_VIEWS: DayViewEntry[] = [
  { view: 'today', path: getDayPath(), icon: Icons.Day, label: 'Tasks.today' },
  { view: 'tasks', path: getDayTasksPath(), icon: Icons.Tasks, label: 'Tasks.tab' },
  { view: 'agenda', path: getDayAgendaPath(), icon: Icons.Calendar, label: 'Calendar.title' },
  { view: 'notes', path: getDayNotesPath(), icon: Icons.Notes, label: 'Notes.title' },
  {
    view: 'saved',
    path: getDaySavedPath(),
    icon: Icons.Bookmark,
    label: 'Room.header.saved',
    short: 'Day.tabs.saved',
  },
];

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** What an address under My day shows. */
export const dayPlace = (pathname: string): { view: DayView; noteId?: string } => {
  const note = matchPath(DAY_NOTE_PATH, pathname);
  if (note?.params.noteId) return { view: 'notes', noteId: decoded(note.params.noteId) };
  if (matchPath(DAY_TASKS_PATH, pathname)) return { view: 'tasks' };
  if (matchPath(DAY_AGENDA_PATH, pathname)) return { view: 'agenda' };
  if (matchPath(DAY_NOTES_PATH, pathname)) return { view: 'notes' };
  if (matchPath(DAY_SAVED_PATH, pathname)) return { view: 'saved' };
  return { view: 'today' };
};

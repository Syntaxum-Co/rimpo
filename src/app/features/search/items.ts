export type SwitcherAction =
  | 'message'
  | 'room'
  | 'space'
  | 'note'
  | 'day'
  | 'tasks'
  | 'agenda'
  | 'activity'
  | 'explore'
  | 'messages'
  | 'settings'
  | 'shortcuts';

/** What the switcher can do besides going somewhere, in order. Labels are translation keys. */
export const SWITCHER_ACTIONS: ReadonlyArray<{ key: SwitcherAction; label: string }> = [
  { key: 'message', label: 'Pages.switcher.new_message' },
  { key: 'room', label: 'Pages.switcher.create_room' },
  { key: 'space', label: 'Pages.switcher.create_space' },
  { key: 'note', label: 'Day.notes.new' },
  { key: 'day', label: 'Phone.tabs.day' },
  { key: 'tasks', label: 'Tasks.mine' },
  { key: 'agenda', label: 'Calendar.title' },
  { key: 'activity', label: 'Pages.switcher.open_activity' },
  { key: 'explore', label: 'Pages.switcher.explore' },
  { key: 'messages', label: 'Pages.switcher.search_messages' },
  { key: 'settings', label: 'Pages.switcher.open_settings' },
  { key: 'shortcuts', label: 'Pages.switcher.shortcuts' },
];

export type SwitcherSection = 'recent' | 'direct' | 'rooms' | 'spaces' | 'actions';
export type SwitcherItem =
  | { kind: 'room'; roomId: string }
  | { kind: 'action'; action: SwitcherAction };
export type SwitcherGroup = { section: SwitcherSection; items: SwitcherItem[] };

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Every word typed starts a word of the label, whatever the accents. */
export const matchesLabel = (label: string, query: string): boolean => {
  const words = plain(label).split(/\s+/);
  const typed = plain(query).split(/\s+/).filter(Boolean);
  return typed.length > 0 && typed.every((part) => words.some((word) => word.startsWith(part)));
};

const rooms = (roomIds: string[]): SwitcherItem[] =>
  roomIds.map((roomId) => ({ kind: 'room', roomId }));

/**
 * The switcher's rows. Nothing typed: where you were last, then the actions. A query: its
 * matches by kind, the kind of the best match first, then the actions it names.
 */
export const switcherGroups = ({
  results,
  recent,
  actions,
  kindOf,
}: {
  /** Matching rooms, best first; undefined while nothing is typed. */
  results?: string[];
  recent: string[];
  actions: SwitcherAction[];
  kindOf: (roomId: string) => 'direct' | 'rooms' | 'spaces';
}): SwitcherGroup[] => {
  const groups: SwitcherGroup[] = [];
  if (results) {
    const byKind = new Map<SwitcherSection, string[]>();
    results.forEach((id) => {
      const kind = kindOf(id);
      byKind.set(kind, [...(byKind.get(kind) ?? []), id]);
    });
    byKind.forEach((ids, section) => groups.push({ section, items: rooms(ids) }));
  } else if (recent.length > 0) {
    groups.push({ section: 'recent', items: rooms(recent) });
  }
  if (actions.length > 0) {
    groups.push({
      section: 'actions',
      items: actions.map((action) => ({ kind: 'action', action })),
    });
  }
  return groups;
};

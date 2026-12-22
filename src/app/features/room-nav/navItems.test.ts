import { describe, expect, it } from 'vitest';
import { FAVORITES_SECTION, navItems, NavListItem } from './navItems';

const none = () => false;
const among =
  (...ids: string[]) =>
  (id: string) =>
    ids.includes(id);

const base = {
  sections: [
    { id: 'space', roomIds: ['general', 'release'] },
    { id: 'other', roomIds: ['lounge'] },
  ],
  filter: 'all' as const,
  isUnread: none,
  isFavorite: none,
  isClosed: none,
  isKept: none,
};

/** `[title]` for a section, the ID for a room. */
const text = (items: NavListItem[]) =>
  items.map((item) => (item.kind === 'section' ? `[${item.sectionId}]` : item.roomId));

describe('navItems', () => {
  it('lists each section under its title', () => {
    expect(text(navItems(base))).toEqual(['[space]', 'general', 'release', '[other]', 'lounge']);
  });

  it('moves favorites to a first section, each once', () => {
    const sections = [...base.sections, { id: 'second', roomIds: ['release', 'infra'] }];
    expect(text(navItems({ ...base, sections, isFavorite: among('release', 'lounge') }))).toEqual([
      `[${FAVORITES_SECTION}]`,
      'release',
      'lounge',
      '[space]',
      'general',
      '[second]',
      'infra',
    ]);
  });

  it('keeps only unread rooms and the open one when filtering, without empty titles', () => {
    expect(
      text(navItems({ ...base, filter: 'unread', isUnread: among('release'), emptySections: true }))
    ).toEqual(['[space]', 'release']);
    expect(text(navItems({ ...base, filter: 'unread', isKept: among('lounge') }))).toEqual([
      '[other]',
      'lounge',
    ]);
    expect(navItems({ ...base, filter: 'unread' })).toEqual([]);
  });

  it('keeps the title and the unread rooms of a closed section', () => {
    expect(
      text(navItems({ ...base, isClosed: among('space'), isUnread: among('general') }))
    ).toEqual(['[space]', 'general', '[other]', 'lounge']);
    expect(text(navItems({ ...base, isClosed: among('space', 'other') }))).toEqual([
      '[space]',
      '[other]',
    ]);
  });

  it('lists a room of two sections once only when asked to', () => {
    const sections = [
      { id: 'a', roomIds: ['shared'] },
      { id: 'b', roomIds: ['shared', 'own'] },
    ];
    expect(text(navItems({ ...base, sections }))).toEqual([
      '[a]',
      'shared',
      '[b]',
      'shared',
      'own',
    ]);
    expect(text(navItems({ ...base, sections, unique: true }))).toEqual([
      '[a]',
      'shared',
      '[b]',
      'own',
    ]);
  });

  it('indents nested sections, keeps their parent, and closes them with it', () => {
    const sections = [
      { id: 'company', roomIds: [] },
      { id: 'design', roomIds: ['brand', 'web'], depth: 1 },
      { id: 'family', roomIds: ['trip'] },
    ];
    expect(navItems({ ...base, sections }).map(({ depth }) => depth)).toEqual([0, 1, 1, 1, 0, 0]);
    expect(text(navItems({ ...base, sections, isClosed: among('company') }))).toEqual([
      '[company]',
      '[family]',
      'trip',
    ]);
    expect(
      text(navItems({ ...base, sections, isClosed: among('company'), isUnread: among('web') }))
    ).toEqual(['[company]', '[design]', 'web', '[family]', 'trip']);
  });

  it('shows the title of a section without rooms only when asked to', () => {
    const sections = [{ id: 'empty', roomIds: [] }];
    expect(navItems({ ...base, sections })).toEqual([]);
    expect(text(navItems({ ...base, sections, emptySections: true }))).toEqual(['[empty]']);
  });
});

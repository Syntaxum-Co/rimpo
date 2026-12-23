import { describe, expect, it } from 'vitest';
import { getDayNotePath } from '../../pages/pathUtils';
import { DAY_VIEWS, dayPlace } from './dayViews';

describe('dayPlace', () => {
  it('knows each view by its address', () => {
    DAY_VIEWS.forEach(({ view, path }) => expect(dayPlace(path)).toEqual({ view }));
  });
  it('reads the page in the address of a note', () => {
    expect(dayPlace(getDayNotePath('$a/b+c'))).toEqual({ view: 'notes', noteId: '$a/b+c' });
    expect(dayPlace('/day/notes/new/')).toEqual({ view: 'notes', noteId: 'new' });
  });
  it('falls back to today', () => {
    expect(dayPlace('/day/other/')).toEqual({ view: 'today' });
  });
});

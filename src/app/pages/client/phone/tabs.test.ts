import { describe, expect, it } from 'vitest';
import {
  cameFromConversations,
  keepOpener,
  openedFrom,
  phoneLocation,
  screenKey,
  tabRootPath,
  tabSwitch,
} from './tabs';

describe('screenKey', () => {
  it('is one for the views of My day, one for its notes, and the path elsewhere', () => {
    expect(screenKey('/day/')).toBe(screenKey('/day/agenda/'));
    expect(screenKey('/day/notes/new/')).toBe(screenKey('/day/notes/%24page/'));
    expect(screenKey('/day/notes/')).not.toBe(screenKey('/day/notes/new/'));
    expect(screenKey('/home/')).toBe('/home/');
  });
});

describe('phoneLocation', () => {
  it.each([
    ['/home/', 'conversations'],
    ['/!space:server/', 'conversations'],
    ['/direct/', 'direct'],
    ['/inbox/', 'activity'],
    ['/day/', 'day'],
    ['/day/tasks/', 'day'],
    ['/day/agenda/', 'day'],
    ['/day/notes/', 'day'],
    ['/day/saved/', 'day'],
  ])('treats %s as the %s root', (pathname, tab) => {
    expect(phoneLocation(pathname)).toEqual({ tab, root: true });
  });

  it.each([
    ['/home/!room:server/', 'conversations'],
    ['/home/search/', 'conversations'],
    ['/!space:server/!room:server/', 'conversations'],
    ['/spaces/', 'conversations'],
    ['/explore/', 'conversations'],
    ['/create', 'conversations'],
    ['/saved/', 'conversations'],
    ['/tasks/', 'conversations'],
    ['/agenda/', 'conversations'],
    ['/settings/', 'conversations'],
    ['/settings/devices/', 'conversations'],
    ['/verify/', 'conversations'],
    ['/direct/!room:server/', 'direct'],
    ['/direct/create/', 'direct'],
    ['/inbox/notifications/', 'activity'],
    ['/inbox/invites/', 'activity'],
    ['/day/notes/new/', 'day'],
    ['/day/notes/%24page/', 'day'],
  ])('treats %s as a pushed screen of %s', (pathname, tab) => {
    expect(phoneLocation(pathname)).toEqual({ tab, root: false });
  });

  it.each(['/agents/', '/agents/@notes:server/', '/agents-manage/', '/agents-manage/new/'])(
    'treats %s as a pushed screen of the tab that opened it',
    (pathname) => {
      expect(phoneLocation(pathname, { phoneOpenedFrom: 'direct' })).toEqual({
        tab: 'direct',
        root: false,
      });
      expect(phoneLocation(pathname, { phoneOpenedFrom: 'activity' })).toEqual({
        tab: 'activity',
        root: false,
      });
    }
  );

  it('puts a cold link to Agents under Rooms', () => {
    expect(phoneLocation('/agents/')).toEqual({ tab: 'conversations', root: false });
    expect(phoneLocation('/agents/', { phoneOpenedFrom: 'agents' })).toEqual({
      tab: 'conversations',
      root: false,
    });
  });
});

describe('openedFrom', () => {
  it('reads the opening tab from router state', () => {
    expect(openedFrom({ phoneOpenedFrom: 'direct' })).toBe('direct');
    expect(openedFrom({ phoneOpenedFrom: 'elsewhere' })).toBeUndefined();
    expect(openedFrom(null)).toBeUndefined();
  });
});

describe('keepOpener', () => {
  it('carries the opening tab to the next Agents screen, and nothing else', () => {
    expect(keepOpener({ phoneOpenedFrom: 'activity', other: 1 })).toEqual({
      phoneOpenedFrom: 'activity',
    });
    expect(keepOpener({ phoneTabFromConversations: true })).toBeUndefined();
    expect(keepOpener(undefined)).toBeUndefined();
  });
});

describe('tabSwitch', () => {
  it('does nothing for the current tab', () => {
    expect(tabSwitch('direct', 'direct', true)).toBe('none');
  });

  it('pushes when leaving Conversations', () => {
    expect(tabSwitch('conversations', 'direct', false)).toBe('push');
    expect(tabSwitch('conversations', 'activity', false)).toBe('push');
  });

  it('replaces between the other tabs', () => {
    expect(tabSwitch('direct', 'activity', true)).toBe('replace');
    expect(tabSwitch('activity', 'direct', false)).toBe('replace');
  });

  it('goes back to Conversations when it is the entry below, else replaces', () => {
    expect(tabSwitch('direct', 'conversations', true)).toBe('back');
    expect(tabSwitch('activity', 'conversations', true)).toBe('back');
    expect(tabSwitch('direct', 'conversations', false)).toBe('replace');
  });
});

describe('cameFromConversations', () => {
  it('reads the flag from router state', () => {
    expect(cameFromConversations({ phoneTabFromConversations: true })).toBe(true);
    expect(cameFromConversations({ phoneTabFromConversations: 'yes' })).toBe(false);
    expect(cameFromConversations(null)).toBe(false);
    expect(cameFromConversations(undefined)).toBe(false);
  });
});

describe('tabRootPath', () => {
  it.each([
    ['/direct/!room:server/', '/direct/'],
    ['/direct/create/', '/direct/'],
    ['/inbox/notifications/', '/inbox/'],
    ['/home/!room:server/', '/home/'],
    ['/!space:server/!room:server/', '/home/'],
    ['/agents/', '/home/'],
    ['/settings/', '/home/'],
  ])('sends a cold link to %s back to %s', (pathname, root) => {
    expect(tabRootPath(pathname)).toBe(root);
  });

  it('sends Agents back to the tab that opened it', () => {
    expect(tabRootPath('/agents/', { phoneOpenedFrom: 'direct' })).toBe('/direct/');
  });
});

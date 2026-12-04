import { describe, expect, it } from 'vitest';
import { cameFromConversations, phoneLocation, tabSwitch } from './tabs';

describe('phoneLocation', () => {
  it.each([
    ['/home/', 'conversations'],
    ['/direct/', 'conversations'],
    ['/!space:server/', 'conversations'],
    ['/agents/', 'agents'],
    ['/inbox/', 'activity'],
  ])('treats %s as the %s root', (pathname, tab) => {
    expect(phoneLocation(pathname)).toEqual({ tab, root: true });
  });

  it.each([
    ['/home/!room:server/', 'conversations'],
    ['/home/search/', 'conversations'],
    ['/direct/!room:server/', 'conversations'],
    ['/!space:server/!room:server/', 'conversations'],
    ['/spaces/', 'conversations'],
    ['/explore/', 'conversations'],
    ['/create', 'conversations'],
    ['/settings/', 'conversations'],
    ['/settings/devices/', 'conversations'],
    ['/verify/', 'conversations'],
    ['/agents/@notes:server/', 'agents'],
    ['/agents-manage/', 'agents'],
    ['/agents-manage/new/', 'agents'],
    ['/agents-manage/notes/', 'agents'],
    ['/inbox/notifications/', 'activity'],
    ['/inbox/invites/', 'activity'],
  ])('treats %s as a pushed screen of %s', (pathname, tab) => {
    expect(phoneLocation(pathname)).toEqual({ tab, root: false });
  });
});

describe('tabSwitch', () => {
  it('does nothing for the current tab', () => {
    expect(tabSwitch('agents', 'agents', true)).toBe('none');
  });

  it('pushes when leaving Conversations', () => {
    expect(tabSwitch('conversations', 'agents', false)).toBe('push');
    expect(tabSwitch('conversations', 'activity', false)).toBe('push');
  });

  it('replaces between the other tabs', () => {
    expect(tabSwitch('agents', 'activity', true)).toBe('replace');
    expect(tabSwitch('activity', 'agents', false)).toBe('replace');
  });

  it('goes back to Conversations when it is the entry below, else replaces', () => {
    expect(tabSwitch('activity', 'conversations', true)).toBe('back');
    expect(tabSwitch('activity', 'conversations', false)).toBe('replace');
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

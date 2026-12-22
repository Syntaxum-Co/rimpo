import { describe, expect, it } from 'vitest';
import { getMemberServers, getRoomReaders } from './roomAccess';

const access = { encrypted: false, joinRule: 'invite', history: 'shared' };

describe('getRoomReaders', () => {
  it('says that servers can read a private room without encryption', () => {
    expect(getRoomReaders(access)).toBe('servers');
    expect(getRoomReaders({ ...access, encrypted: true })).toBe('people');
  });

  it('names the widest group that can get in', () => {
    expect(getRoomReaders({ ...access, joinRule: 'public', encrypted: true })).toBe('anyone_joins');
    expect(getRoomReaders({ ...access, joinRule: 'restricted' })).toBe('space_joins');
    expect(getRoomReaders({ ...access, joinRule: 'knock_restricted' })).toBe('space_joins');
    expect(getRoomReaders({ ...access, joinRule: 'knock', encrypted: true })).toBe('people');
  });

  it('counts strangers only where they can read the text', () => {
    const world = { ...access, history: 'world_readable' };
    expect(getRoomReaders(world)).toBe('anyone');
    expect(getRoomReaders({ ...world, encrypted: true })).toBe('people');
  });
});

describe('getMemberServers', () => {
  it('lists each server once, largest first, and keeps ports', () => {
    expect(getMemberServers(['@a:b.org', '@b:a.org', '@c:a.org', '@d:x.org:8448', 'odd'])).toEqual([
      'a.org',
      'b.org',
      'x.org:8448',
    ]);
  });
});

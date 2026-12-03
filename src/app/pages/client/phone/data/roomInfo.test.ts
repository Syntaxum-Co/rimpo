import { describe, expect, it } from 'vitest';
import { roomInfoPath } from './roomInfo';

describe('roomInfoPath', () => {
  it('adds info/ to a room path', () => {
    expect(roomInfoPath('/home/%23release%3Alocalhost/')).toBe(
      '/home/%23release%3Alocalhost/info/'
    );
  });

  it('adds the trailing slash a path may lack', () => {
    expect(roomInfoPath('/direct/!abc%3Alocalhost')).toBe('/direct/!abc%3Alocalhost/info/');
  });

  it('drops the event segment of a room path at an event', () => {
    expect(roomInfoPath('/%23north%3Alocalhost/!abc%3Alocalhost/%24evt%2Fx/', '$evt/x')).toBe(
      '/%23north%3Alocalhost/!abc%3Alocalhost/info/'
    );
  });
});

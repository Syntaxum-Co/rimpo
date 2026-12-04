import { describe, expect, it } from 'vitest';
import {
  roomInfoPath,
  roomInfoPathOfSettings,
  roomPathOfThread,
  roomSettingsPath,
  roomThreadPath,
} from './roomInfo';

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

describe('roomThreadPath', () => {
  it('adds thread/<root>/ to a room path, with the root encoded', () => {
    expect(roomThreadPath('/home/%23release%3Alocalhost/', undefined, '$root/x')).toBe(
      '/home/%23release%3Alocalhost/thread/%24root%2Fx/'
    );
  });

  it('drops the event segment of a room path at an event', () => {
    expect(roomThreadPath('/%23north%3Alocalhost/!abc%3Alocalhost/%24evt/', '$evt', '$root')).toBe(
      '/%23north%3Alocalhost/!abc%3Alocalhost/thread/%24root/'
    );
  });
});

describe('roomPathOfThread', () => {
  it('drops the thread segments', () => {
    expect(roomPathOfThread('/%23north%3Alocalhost/!abc%3Alocalhost/thread/%24root/')).toBe(
      '/%23north%3Alocalhost/!abc%3Alocalhost/'
    );
  });

  it('keeps a path without a thread', () => {
    expect(roomPathOfThread('/home/!abc%3Alocalhost')).toBe('/home/!abc%3Alocalhost/');
  });
});

describe('roomSettingsPath', () => {
  it('puts settings/ in place of info/', () => {
    expect(roomSettingsPath('/home/%23release%3Alocalhost/info/')).toBe(
      '/home/%23release%3Alocalhost/settings/'
    );
    expect(roomSettingsPath('/%23north%3Alocalhost/!abc%3Alocalhost/info')).toBe(
      '/%23north%3Alocalhost/!abc%3Alocalhost/settings/'
    );
  });

  it('round-trips with roomInfoPathOfSettings', () => {
    const info = '/direct/!abc%3Alocalhost/info/';
    expect(roomInfoPathOfSettings(roomSettingsPath(info))).toBe(info);
  });

  it('leaves a path without the segment as it is', () => {
    expect(roomInfoPathOfSettings('/home/%23settings%3Alocalhost/')).toBe(
      '/home/%23settings%3Alocalhost/'
    );
  });
});

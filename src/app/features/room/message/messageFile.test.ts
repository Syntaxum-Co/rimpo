import { describe, expect, it } from 'vitest';
import { getMessageFile } from './messageFile';

const url = 'mxc://example.org/abc';

describe('getMessageFile', () => {
  it('reads files, images, video and audio', () => {
    ['m.file', 'm.image', 'm.video', 'm.audio'].forEach((msgtype) =>
      expect(
        getMessageFile({ msgtype, url, body: 'a.bin', info: { mimetype: 'x/y' } })
      ).toMatchObject({ url, name: 'a.bin', mimeType: 'x/y' })
    );
  });

  it('prefers the file name over a caption', () => {
    const content = { msgtype: 'm.image', url, body: 'Our new logo', filename: 'logo.png' };
    expect(getMessageFile(content)?.name).toBe('logo.png');
  });

  it('keeps the key of an encrypted file', () => {
    const file = { url, key: {}, iv: '', hashes: {} };
    expect(getMessageFile({ msgtype: 'm.file', body: 'a.bin', file })).toMatchObject({
      url,
      encInfo: file,
    });
  });

  it('has nothing for text or for a file without an address', () => {
    expect(getMessageFile({ msgtype: 'm.text', body: 'hi', url })).toBeUndefined();
    expect(getMessageFile({ msgtype: 'm.file', body: 'a.bin' })).toBeUndefined();
  });
});

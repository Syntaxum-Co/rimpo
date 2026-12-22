import { describe, expect, it } from 'vitest';
import { getForwardContent } from './forwardContent';

describe('getForwardContent', () => {
  it('drops what points at the original room', () => {
    const content = {
      msgtype: 'm.text',
      body: '> <@bob:x> hi\n\nyes @carol',
      format: 'org.matrix.custom.html',
      formatted_body: '<mx-reply><blockquote>hi</blockquote></mx-reply>yes @carol',
      'm.mentions': { user_ids: ['@carol:x'] },
      'm.relates_to': { 'm.in_reply_to': { event_id: '$1' } },
      'm.new_content': { body: 'old' },
      'com.rimpo.agent.ui': { surface: 1 },
    };
    expect(getForwardContent(content)).toEqual({
      msgtype: 'm.text',
      body: 'yes @carol',
      format: 'org.matrix.custom.html',
      formatted_body: 'yes @carol',
      'm.mentions': {},
    });
  });

  it('keeps a quote the person wrote', () => {
    const body = '> <b> not a reply\n\nmy text';
    expect(getForwardContent({ msgtype: 'm.text', body }).body).toBe(body);
  });

  it('reuses an encrypted file with its key', () => {
    const file = { url: 'mxc://x/1', key: { k: 'k' }, iv: 'iv', hashes: { sha256: 'h' }, v: 'v2' };
    const info = { size: 3, mimetype: 'text/plain' };
    expect(getForwardContent({ msgtype: 'm.file', body: 'a.txt', file, info })).toEqual({
      msgtype: 'm.file',
      body: 'a.txt',
      file,
      info,
      'm.mentions': {},
    });
  });
});

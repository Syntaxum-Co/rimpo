import { MatrixEvent } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { fileName, fileSize, isFileEvent, mergeFiles } from './roomFiles';

const event = (id: string, ts: number, content: Record<string, unknown>) =>
  new MatrixEvent({
    type: 'm.room.message',
    event_id: id,
    room_id: '!r:s',
    sender: '@a:s',
    origin_server_ts: ts,
    content,
  });

describe('room files', () => {
  it('takes files, not text or edits of files', () => {
    expect(isFileEvent(event('$1', 1, { msgtype: 'm.image', body: 'a.png' }))).toBe(true);
    expect(isFileEvent(event('$2', 1, { msgtype: 'm.text', body: 'a.png' }))).toBe(false);
    expect(
      isFileEvent(event('$3', 1, { msgtype: 'm.file', body: '* a', 'm.new_content': {} }))
    ).toBe(false);
  });

  it('lists each file once, newest first', () => {
    const old = event('$old', 1, { msgtype: 'm.file', body: 'old' });
    const recent = event('$new', 2, { msgtype: 'm.file', body: 'new' });
    const list = mergeFiles([old], [recent, old, event('$t', 3, { msgtype: 'm.text', body: 't' })]);
    expect(list.map((mEvent) => mEvent.getId())).toEqual(['$new', '$old']);
  });

  it('reads the name and size without trusting them', () => {
    expect(fileName({ body: 'caption', filename: 'plan.pdf' })).toBe('plan.pdf');
    expect(fileName({ body: ' ' })).toBeUndefined();
    expect(fileName({ body: 3 })).toBeUndefined();
    expect(fileSize({ info: { size: 'big' } })).toBeUndefined();
    expect(fileSize({ info: { size: 12 } })).toBe(12);
  });
});

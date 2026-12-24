import { describe, expect, it } from 'vitest';
import { MatrixEvent } from 'matrix-js-sdk';
import { previewText } from '../data/preview';
import {
  isLiveTimelineEvent,
  isOwnPreviewEvent,
  isPreviewEvent,
  PreviewEvent,
  previewInputFor,
} from './usePreview';

const ME = '@me:server';

const message = (
  content: Record<string, unknown>,
  type = 'm.room.message',
  sender = '@marcus:server'
): MatrixEvent => new MatrixEvent({ type, content, sender, event_id: '$e', room_id: '!r' });

const named = (event: MatrixEvent, name: string): PreviewEvent =>
  Object.assign(Object.create(event) as MatrixEvent, { sender: { name } });

describe('previewInputFor', () => {
  it('reads text with the sender first name in rooms', () => {
    const event = named(message({ msgtype: 'm.text', body: 'deploy is out' }), 'Marcus Lee');
    expect(previewText(previewInputFor(event, ME, false))).toBe('Marcus: deploy is out');
  });

  it.each([
    ['m.image', 'Photo'],
    ['m.video', 'Video'],
    ['m.audio', 'Audio'],
    ['m.file', 'File'],
  ])('labels %s as %s', (msgtype, label) => {
    const event = named(message({ msgtype, body: 'IMG_1.jpg' }), 'Marcus');
    expect(previewText(previewInputFor(event, ME, true))).toBe(label);
  });

  it('keeps notices and emotes', () => {
    const notice = named(message({ msgtype: 'm.notice', body: 'build green' }), 'Bot');
    expect(previewInputFor(notice, ME, false).kind).toBe('notice');
    const emote = named(message({ msgtype: 'm.emote', body: 'waves' }), 'Ana');
    expect(previewText(previewInputFor(emote, ME, false))).toBe('Ana waves');
  });

  it('shows "Encrypted message" for undecrypted and undecryptable events, never the error', () => {
    const pending = message({ algorithm: 'm.megolm.v1.aes-sha2' }, 'm.room.encrypted');
    expect(previewInputFor(pending, ME, false).kind).toBe('encrypted');
    const failed = Object.assign(Object.create(pending) as MatrixEvent, {
      isDecryptionFailure: () => true,
      getContent: () => ({
        msgtype: 'm.bad.encrypted',
        body: '** Unable to decrypt: DecryptionError **',
      }),
      getType: () => 'm.room.message',
    });
    const input = previewInputFor(failed, ME, false);
    expect(input.kind).toBe('undecryptable');
    expect(previewText(input)).toBe('Encrypted message');
  });

  it('uses the sticker description and falls back to "other" for unknown msgtypes', () => {
    const sticker = named(message({ body: 'thumbs up' }, 'm.sticker'), 'Ana');
    expect(previewText(previewInputFor(sticker, ME, false))).toBe('Ana: thumbs up');
    const custom = named(message({ msgtype: 'org.example', body: 'custom' }), 'Ana');
    expect(previewInputFor(custom, ME, false).kind).toBe('other');
  });

  it('says You for own messages', () => {
    const own = named(message({ msgtype: 'm.text', body: 'on it' }, 'm.room.message', ME), 'Me');
    expect(previewText(previewInputFor(own, ME, true))).toBe('You: on it');
  });
});

describe('isPreviewEvent', () => {
  it('accepts messages, encrypted events and stickers', () => {
    expect(isPreviewEvent(message({ msgtype: 'm.text', body: 'hi' }))).toBe(true);
    expect(isPreviewEvent(message({}, 'm.room.encrypted'))).toBe(true);
    expect(isPreviewEvent(message({ body: 'x' }, 'm.sticker'))).toBe(true);
  });

  it('skips state, reactions and edits', () => {
    expect(isPreviewEvent(message({ name: 'x' }, 'm.room.name'))).toBe(false);
    expect(isPreviewEvent(message({}, 'm.reaction'))).toBe(false);
    const edit = message({
      msgtype: 'm.text',
      body: '* fixed',
      'm.new_content': { msgtype: 'm.text', body: 'fixed' },
      'm.relates_to': { rel_type: 'm.replace', event_id: '$orig' },
    });
    expect(isPreviewEvent(edit)).toBe(false);
  });
});

describe('isOwnPreviewEvent', () => {
  it('leaves out pages, appointments and what can not be read', () => {
    const text = { msgtype: 'm.text', body: 'Buy coffee' };
    expect(isOwnPreviewEvent(message(text))).toBe(true);
    expect(isOwnPreviewEvent(message({ ...text, 'com.rimpo.task': { version: 1 } }))).toBe(true);
    expect(isOwnPreviewEvent(message({ ...text, 'com.rimpo.note': { version: 1 } }))).toBe(false);
    expect(isOwnPreviewEvent(message({ ...text, 'com.rimpo.appointment': {} }))).toBe(false);
    expect(isOwnPreviewEvent(message({}, 'm.room.encrypted'))).toBe(false);
  });
});

describe('isLiveTimelineEvent', () => {
  it('accepts live additions at the end of the timeline', () => {
    expect(isLiveTimelineEvent(false, { liveEvent: true })).toBe(true);
  });

  it.each<[boolean | undefined, { liveEvent?: boolean } | undefined]>([
    [true, { liveEvent: false }],
    [false, { liveEvent: false }],
    [false, undefined],
    [undefined, {}],
  ])('ignores back-pagination and non-live additions (%o, %o)', (toStart, data) => {
    expect(isLiveTimelineEvent(toStart, data)).toBe(false);
  });
});

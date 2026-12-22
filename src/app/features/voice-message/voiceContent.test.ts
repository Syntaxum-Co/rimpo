import { describe, expect, it } from 'vitest';
import {
  isVoiceMessage,
  voiceDetails,
  voiceEvents,
  voiceLength,
  voiceMessageContent,
  voicePreview,
} from './voiceContent';

const uploaded = {
  mxc: 'mxc://server/abc',
  mimetype: 'audio/ogg',
  size: 4000,
  durationMs: 1234.6,
  waveform: [0, 512, 1024],
};
const encInfo = { v: 'v2', key: { k: 'key' }, iv: 'iv', hashes: { sha256: 'hash' } } as never;

describe('voiceMessageContent', () => {
  it('carries the MSC3245 voice mark and MSC1767 details', () => {
    expect(voiceMessageContent(uploaded)).toEqual({
      msgtype: 'm.audio',
      body: 'Voice message',
      url: 'mxc://server/abc',
      info: { mimetype: 'audio/ogg', size: 4000, duration: 1235 },
      'org.matrix.msc1767.text': 'Voice message',
      'org.matrix.msc1767.audio': { duration: 1235, waveform: [0, 512, 1024] },
      'org.matrix.msc3245.voice': {},
    });
  });
  it('puts the address and keys of an encrypted upload in `file`, never in `url`', () => {
    const content = voiceMessageContent({ ...uploaded, encInfo });
    expect(content.url).toBeUndefined();
    expect(content.file).toMatchObject({ url: 'mxc://server/abc', iv: 'iv', v: 'v2' });
  });
  it('leaves the waveform out when there is none', () => {
    const content = voiceMessageContent({ ...uploaded, waveform: undefined });
    expect(content['org.matrix.msc1767.audio']).toEqual({ duration: 1235 });
  });
});

describe('reading voice messages', () => {
  const base = { msgtype: 'm.audio', body: 'Voice message' };
  it('tells them from audio files', () => {
    expect(isVoiceMessage({ ...base, 'org.matrix.msc3245.voice': {} })).toBe(true);
    expect(isVoiceMessage({ ...base, 'm.voice': {} })).toBe(true);
    expect(isVoiceMessage(base)).toBe(false);
    expect(isVoiceMessage({ ...base, 'org.matrix.msc3245.voice': 'yes' })).toBe(false);
    expect(isVoiceMessage({ msgtype: 'm.text', 'org.matrix.msc3245.voice': {} })).toBe(false);
  });
  it('falls back to the file length, and drops malformed details', () => {
    expect(voiceDetails({ ...base, info: { duration: 900 } })).toEqual({ durationMs: 900 });
    expect(
      voiceDetails({
        ...base,
        'org.matrix.msc1767.audio': { duration: -4, waveform: [3, 'x', null, -9, Infinity] },
      })
    ).toEqual({ durationMs: undefined, waveform: [3, 0, 0, 0, 0] });
    expect(voiceDetails({ 'org.matrix.msc1767.audio': { waveform: [0, 0] } }).waveform).toBe(
      undefined
    );
    expect(voiceDetails({ 'org.matrix.msc1767.audio': [], info: null })).toEqual({});
  });
  it('previews with the length when it is known', () => {
    const voice = { ...base, 'org.matrix.msc3245.voice': {} };
    expect(voiceLength(base)).toBeUndefined();
    expect(voiceLength(voice)).toBe(0);
    expect(voiceLength({ ...voice, info: { duration: 12_000 } })).toBe(12_000);
    expect(voicePreview(0, 'Voice message')).toBe('Voice message');
    expect(voicePreview(12_000, 'Voice message')).toBe('Voice message (0:12)');
  });
});

describe('voiceEvents', () => {
  const content = { msgtype: 'm.audio', body: 'Voice message' };
  const replyDraft = { userId: '@bob:s', eventId: '$reply', body: 'hi' };
  const thread = {
    rel_type: 'm.thread',
    event_id: '$root',
    is_falling_back: false,
    'm.in_reply_to': { event_id: '$reply' },
  };

  it('sends one event with no relation from the room composer', () => {
    expect(voiceEvents(content, { ownUserId: '@me:s' })).toEqual([
      { ...content, 'm.mentions': {} },
    ]);
  });
  it('replies, and mentions the person replied to but not oneself', () => {
    const [event] = voiceEvents(content, { ownUserId: '@me:s', replyDraft });
    expect(event['m.relates_to']).toEqual({ 'm.in_reply_to': { event_id: '$reply' } });
    expect(event['m.mentions']).toEqual({ user_ids: ['@bob:s'] });
    const [own] = voiceEvents(content, { ownUserId: '@bob:s', replyDraft });
    expect(own['m.mentions']).toEqual({});
  });
  it('stays in the thread of the message it replies to', () => {
    const relation = { rel_type: 'm.thread', event_id: '$root' };
    const [event] = voiceEvents(content, {
      ownUserId: '@me:s',
      replyDraft: { ...replyDraft, relation },
    });
    expect(event['m.relates_to']).toEqual(thread);
  });
  it('uses the thread composer relation, and also sends to the room when asked', () => {
    const target = { ownUserId: '@me:s', threadRootId: '$root', threadRelation: thread };
    expect(voiceEvents(content, target)).toHaveLength(1);
    const events = voiceEvents(content, { ...target, alsoSendToRoom: true });
    expect(events.map((event) => event['m.relates_to'])).toEqual([
      thread,
      { 'm.in_reply_to': { event_id: '$root' } },
    ]);
  });
});

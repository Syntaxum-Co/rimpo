import { describe, expect, it } from 'vitest';
import { mentionsUser, notificationPreview, replyTarget, shouldNotify } from './notifyDecision';

const base = {
  pushNotify: false,
  msgtype: 'm.text',
  direct: false,
  mentionsMe: false,
  repliesToMe: false,
};

describe('shouldNotify', () => {
  it('follows the push rules', () => {
    expect(shouldNotify({ ...base, pushNotify: true })).toBe(true);
    expect(shouldNotify(base)).toBe(false);
  });

  it('lets an agent notice through in a DM, on a mention or a reply to me', () => {
    const notice = { ...base, msgtype: 'm.notice' };
    expect(shouldNotify(notice)).toBe(false);
    expect(shouldNotify({ ...notice, direct: true })).toBe(true);
    expect(shouldNotify({ ...notice, mentionsMe: true })).toBe(true);
    expect(shouldNotify({ ...notice, repliesToMe: true })).toBe(true);
  });

  it('does not let other muted text through', () => {
    expect(shouldNotify({ ...base, direct: true, mentionsMe: true })).toBe(false);
  });
});

describe('content helpers', () => {
  it('reads mentions and reply targets defensively', () => {
    expect(mentionsUser({ 'm.mentions': { user_ids: ['@me:s'] } }, '@me:s')).toBe(true);
    expect(mentionsUser({ 'm.mentions': { user_ids: 'x' } }, '@me:s')).toBe(false);
    expect(mentionsUser({}, '@me:s')).toBe(false);
    expect(replyTarget({ 'm.relates_to': { 'm.in_reply_to': { event_id: '$a' } } })).toBe('$a');
    expect(replyTarget({ 'm.relates_to': { 'm.in_reply_to': { event_id: 3 } } })).toBeUndefined();
  });
});

describe('notificationPreview', () => {
  const labels = { image: 'Foto', video: 'Vídeo', audio: 'Áudio', file: 'Arquivo' };
  const plain = (content: Record<string, unknown>) =>
    typeof content.body === 'string' ? content.body : undefined;

  it('shows the text, or a word for media', () => {
    expect(
      notificationPreview(
        'm.room.message',
        { msgtype: 'm.text', body: 'oi  tudo\nbem' },
        labels,
        plain
      )
    ).toBe('oi tudo bem');
    expect(
      notificationPreview(
        'm.room.message',
        { msgtype: 'm.image', body: 'IMG_1.jpg' },
        labels,
        plain
      )
    ).toBe('Foto');
    expect(
      notificationPreview('m.room.message', { msgtype: 'm.file', body: 'a.pdf' }, labels, plain)
    ).toBe('Arquivo');
    expect(notificationPreview('m.sticker', { body: 'x' }, labels, plain)).toBe('Foto');
    expect(
      notificationPreview('m.room.message', { msgtype: 'm.emote', body: 'acena' }, labels, plain)
    ).toBe('* acena');
  });

  it('cuts long text and gives nothing for an empty body', () => {
    const long = notificationPreview(
      'm.room.message',
      { msgtype: 'm.text', body: 'a'.repeat(500) },
      labels,
      plain
    );
    expect(long).toHaveLength(200);
    expect(long?.endsWith('…')).toBe(true);
    expect(
      notificationPreview('m.room.message', { msgtype: 'm.text', body: '  ' }, labels, plain)
    ).toBeUndefined();
  });
});

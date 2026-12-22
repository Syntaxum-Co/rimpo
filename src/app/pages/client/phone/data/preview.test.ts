import { describe, expect, it } from 'vitest';
import { PreviewInput, PreviewLabels, previewParts, previewText } from './preview';

const base: PreviewInput = {
  kind: 'text',
  body: 'deploy is out',
  senderId: '@marcus:localhost',
  senderName: 'Marcus Silva',
  ownUserId: '@me:localhost',
  isDirect: false,
};

describe('previewText', () => {
  it('hides encrypted and undecryptable bodies', () => {
    expect(previewText({ ...base, kind: 'undecryptable', body: 'secret' })).toBe(
      'Encrypted message'
    );
    expect(previewText({ ...base, kind: 'encrypted', body: 'secret' })).toBe('Encrypted message');
  });

  it('prefixes the first name in rooms', () => {
    expect(previewText(base)).toBe('Marcus: deploy is out');
  });

  it('prefixes own messages with You', () => {
    expect(previewText({ ...base, senderId: '@me:localhost', body: 'hello' })).toBe('You: hello');
  });

  it('uses the body only in a DM from the other person', () => {
    expect(previewText({ ...base, isDirect: true })).toBe('deploy is out');
  });

  it('labels media', () => {
    expect(previewText({ ...base, kind: 'image', body: 'IMG.png' })).toBe('Marcus: Photo');
    expect(previewText({ ...base, kind: 'file', body: 'a.pdf' })).toBe('Marcus: File');
  });

  it('truncates long bodies with an ellipsis', () => {
    const out = previewText({ ...base, isDirect: true, body: 'a'.repeat(200) });
    expect(out).toBe(`${'a'.repeat(140)}…`);
  });

  it('collapses newlines', () => {
    expect(previewText({ ...base, isDirect: true, body: 'one\n\ntwo\n three ' })).toBe(
      'one two three'
    );
  });

  it('falls back to the sender localpart when the name is empty', () => {
    expect(previewText({ ...base, senderName: '' })).toBe('marcus: deploy is out');
  });

  it('drops the sender prefix for media from the other person in a DM', () => {
    expect(previewText({ ...base, isDirect: true, kind: 'image' })).toBe('Photo');
    expect(previewText({ ...base, isDirect: true, kind: 'file' })).toBe('File');
  });

  it('keeps You for own media', () => {
    expect(previewText({ ...base, senderId: '@me:localhost', kind: 'image' })).toBe('You: Photo');
    expect(previewText({ ...base, senderId: '@me:localhost', isDirect: true, kind: 'image' })).toBe(
      'You: Photo'
    );
  });

  it('labels video and audio', () => {
    expect(previewText({ ...base, kind: 'video' })).toBe('Marcus: Video');
    expect(previewText({ ...base, kind: 'audio' })).toBe('Marcus: Audio');
  });

  it('renders emotes without a colon', () => {
    expect(previewText({ ...base, kind: 'emote', body: 'waves' })).toBe('Marcus waves');
    expect(previewText({ ...base, kind: 'emote', body: 'waves', senderId: '@me:localhost' })).toBe(
      'You waves'
    );
  });

  it('treats notices like text', () => {
    expect(previewText({ ...base, kind: 'notice' })).toBe('Marcus: deploy is out');
  });

  it('returns empty for other without a body', () => {
    expect(previewText({ ...base, kind: 'other', body: undefined })).toBe('');
  });

  it('truncates only past 140 characters', () => {
    const dm = { ...base, isDirect: true };
    expect(previewText({ ...dm, body: 'a'.repeat(140) })).toBe('a'.repeat(140));
    expect(previewText({ ...dm, body: 'a'.repeat(141) })).toBe(`${'a'.repeat(140)}…`);
  });
});

describe('previewParts', () => {
  it('splits the sender from the text so it can be shown in bold', () => {
    expect(previewParts(base)).toEqual({ sender: 'Marcus', text: 'deploy is out' });
    expect(previewParts({ ...base, isDirect: true })).toEqual({ text: 'deploy is out' });
    expect(previewParts({ ...base, kind: 'emote', body: 'waves' })).toEqual({
      text: 'Marcus waves',
    });
    expect(previewParts({ ...base, kind: 'other', body: undefined })).toEqual({ text: '' });
  });

  it('uses the labels it is given (translations)', () => {
    const pt: PreviewLabels = {
      encrypted: 'Mensagem criptografada',
      you: 'Você',
      image: 'Foto',
      video: 'Vídeo',
      audio: 'Áudio',
      voice: 'Mensagem de voz',
      file: 'Arquivo',
    };
    expect(previewText({ ...base, kind: 'encrypted' }, pt)).toBe('Mensagem criptografada');
    expect(previewText({ ...base, senderId: '@me:localhost', kind: 'image' }, pt)).toBe(
      'Você: Foto'
    );
    expect(previewText({ ...base, isDirect: true, kind: 'audio', voiceMs: 72_000 }, pt)).toBe(
      'Mensagem de voz (1:12)'
    );
    expect(previewParts({ ...base, kind: 'file' }, pt)).toEqual({
      sender: 'Marcus',
      text: 'Arquivo',
    });
  });
});

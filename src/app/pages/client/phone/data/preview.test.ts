import { describe, expect, it } from 'vitest';
import { PreviewInput, previewText } from './preview';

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
});

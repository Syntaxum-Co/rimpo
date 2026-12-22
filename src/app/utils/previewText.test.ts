import { describe, expect, it } from 'vitest';
import { htmlToPreviewText, messagePreviewText } from './previewText';

describe('messagePreviewText', () => {
  it('reads a formatted message from its HTML', () => {
    expect(
      messagePreviewText({
        body: "Perfect, **thanks**. Let's review it on Thursday.",
        format: 'org.matrix.custom.html',
        formatted_body: 'Perfect, <strong>thanks</strong>. Let&#39;s review it on Thursday.',
      })
    ).toBe("Perfect, thanks. Let's review it on Thursday.");
  });

  it('falls back to the plain body without its reply quote', () => {
    expect(messagePreviewText({ body: '> <@a:x> hi\n\nhello' })).toBe('hello');
    expect(messagePreviewText({})).toBeUndefined();
  });

  it('names a voice message with its length', () => {
    const voice = { msgtype: 'm.audio', body: 'Voice message', 'org.matrix.msc3245.voice': {} };
    expect(messagePreviewText(voice)).toBe('Voice message');
    expect(messagePreviewText({ ...voice, info: { duration: 61_000 } })).toBe(
      'Voice message (1:01)'
    );
  });

  it('uses the body when the HTML has no text', () => {
    expect(
      messagePreviewText({
        body: 'image',
        format: 'org.matrix.custom.html',
        formatted_body: '<img>',
      })
    ).toBe('image');
  });
});

describe('htmlToPreviewText', () => {
  it('drops the quoted reply, hides spoilers and joins lines', () => {
    expect(
      htmlToPreviewText(
        '<mx-reply><blockquote>old</blockquote></mx-reply><p>a &amp; b</p><p>c<br/>d <span data-mx-spoiler="">secret</span></p>'
      )
    ).toBe('a & b c d ███');
  });

  it('keeps text that only looks like markup', () => {
    expect(htmlToPreviewText('1 &lt; 2 &#x1F44D; &bogus;')).toBe('1 < 2 👍 &bogus;');
  });
});

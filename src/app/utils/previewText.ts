import i18next from 'i18next';
import { voiceLength, voicePreview } from '../features/voice-message/voiceContent';
import { pollPreview } from '../features/polls/pollContent';
import { eventPreview } from '../features/work-notices/eventNotice';
import { trimReplyFromBody } from './room';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code[0] === '#') {
      const point =
        code[1] === 'x' || code[1] === 'X'
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : entity;
    }
    return ENTITIES[code.toLowerCase()] ?? entity;
  });

/** Plain text of an HTML message body: the quoted reply dropped, spoilers hidden. */
export const htmlToPreviewText = (html: string): string =>
  decodeEntities(
    html
      .replace(/<mx-reply>[\s\S]*?<\/mx-reply>/gi, '')
      .replace(/<span[^>]*data-mx-spoiler[^>]*>[\s\S]*?<\/span>/gi, '███')
      .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|blockquote|pre|tr)>/gi, ' ')
      .replace(/<[^>]*>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();

/**
 * One line that stands for a message in a reply quote or a thread list. A formatted message is
 * read from its HTML, so markdown typed by the sender (`**bold**`) does not show as symbols.
 */
export const messagePreviewText = (content: Record<string, unknown>): string | undefined => {
  const voiceMs = voiceLength(content);
  if (voiceMs !== undefined) {
    return voicePreview(voiceMs, i18next.t('Voice.message') || 'Voice message');
  }
  const poll = pollPreview(content, i18next.t('Polls.name') || 'Poll');
  if (poll) return poll;
  const event = eventPreview(content, (key) => i18next.t(key));
  if (event) return event;
  const { body, format, formatted_body: formattedBody } = content;
  if (format === 'org.matrix.custom.html' && typeof formattedBody === 'string') {
    const text = htmlToPreviewText(formattedBody);
    if (text) return text;
  }
  return typeof body === 'string' ? trimReplyFromBody(body) : undefined;
};

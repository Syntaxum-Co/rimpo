import type { IContent } from 'matrix-js-sdk';
import parse from 'html-dom-parser';
import { ChildNode, isTag, isText } from 'domhandler';
import { sanitizeText } from '../../utils/sanitize';
import { NOTE_KEY } from './dayMessages';

/*
 * A page is an ordinary text message in the person's own room, so any Matrix app can read it and change
 * it. Its text is the message's own: `NOTE_KEY` only says that the message is a page. The
 * contract is docs/my-day.md.
 */
const VERSION = 1;
const HTML_FORMAT = 'org.matrix.custom.html';
export const MAX_NOTE_TITLE = 200;
/**
 * An event is at most 64 KB once encrypted, which takes a third more than the text. This leaves
 * room for the rest of the event.
 */
export const MAX_CONTENT_BYTES = 44_000;

export type NoteText = { text: string; bold?: true; italic?: true };
export type NoteBlockType = 'paragraph' | 'heading' | 'item' | 'check';
export type NoteBlock = { type: NoteBlockType; done?: true; children: NoteText[] };
export type NoteDoc = { title: string; blocks: NoteBlock[] };

const OPEN = '☐ ';
const DONE = '☑ ';

export const emptyBlock = (type: NoteBlockType = 'paragraph'): NoteBlock => ({
  type,
  children: [{ text: '' }],
});
export const emptyDoc = (): NoteDoc => ({ title: '', blocks: [emptyBlock()] });

export const blockText = ({ children }: NoteBlock): string =>
  children.map(({ text }) => text).join('');

export const isEmptyDoc = ({ title, blocks }: NoteDoc): boolean =>
  !title.trim() && blocks.every((block) => !blockText(block).trim());

/** Without empty lines at the end, which the editor may leave. */
const trimmed = (blocks: NoteBlock[]): NoteBlock[] => {
  let end = blocks.length;
  while (end > 0 && !blockText(blocks[end - 1])) end -= 1;
  return blocks.slice(0, end);
};

export const sameDoc = (a: NoteDoc, b: NoteDoc): boolean => {
  const flat = ({ title, blocks }: NoteDoc) =>
    JSON.stringify([
      title.trim(),
      trimmed(blocks).map(({ type, done, children }) => [
        type,
        !!done,
        children
          .filter(({ text }) => text)
          .map(({ text, bold, italic }) => [text, !!bold, !!italic]),
      ]),
    ]);
  return flat(a) === flat(b);
};

/* Writing */

const inline = (children: NoteText[]): string =>
  children
    .map(({ text, bold, italic }) => {
      let html = sanitizeText(text);
      if (!html) return '';
      if (italic) html = `<em>${html}</em>`;
      return bold ? `<strong>${html}</strong>` : html;
    })
    .join('');

const mark = ({ type, done }: NoteBlock): string => {
  if (type !== 'check') return '';
  return done ? DONE : OPEN;
};

const toHtml = (title: string, blocks: NoteBlock[]): string => {
  const parts = [`<h3>${sanitizeText(title)}</h3>`];
  let list = false;
  blocks.forEach((block) => {
    const inList = block.type === 'item' || block.type === 'check';
    if (inList !== list) parts.push(inList ? '<ul>' : '</ul>');
    list = inList;
    const text = `${mark(block)}${inline(block.children)}`;
    if (inList) parts.push(`<li>${text}</li>`);
    else if (block.type === 'heading') parts.push(`<h4>${text}</h4>`);
    else parts.push(text ? `<p>${text}</p>` : '<p><br></p>');
  });
  if (list) parts.push('</ul>');
  return parts.join('');
};

const PREFIX: Record<NoteBlockType, string> = {
  paragraph: '',
  heading: '# ',
  item: '- ',
  check: '',
};
const toPlain = (title: string, blocks: NoteBlock[]): string =>
  [title, ...blocks.map((block) => `${PREFIX[block.type]}${mark(block)}${blockText(block)}`)].join(
    '\n'
  );

/** What a page says as a message. `untitled` names one that has only text. */
export const noteContent = (doc: NoteDoc, untitled: string): IContent => {
  const title = doc.title.trim().slice(0, MAX_NOTE_TITLE) || untitled;
  const blocks = trimmed(doc.blocks);
  return {
    msgtype: 'm.text',
    body: toPlain(title, blocks),
    format: HTML_FORMAT,
    formatted_body: toHtml(title, blocks),
    'm.mentions': {},
    [NOTE_KEY]: { version: VERSION, ...(doc.title.trim() ? {} : { untitled: true }) },
  };
};

/** A change of a message, as other apps expect it. `summary` is what apps without edits show. */
export const editContent = (eventId: string, content: IContent, summary: string): IContent => ({
  msgtype: content.msgtype,
  body: `* ${summary}`,
  'm.mentions': {},
  'm.new_content': content,
  'm.relates_to': { rel_type: 'm.replace', event_id: eventId },
});

export const contentBytes = (content: IContent): number =>
  new TextEncoder().encode(JSON.stringify(content)).length;

/* Reading */

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

const readInline = (nodes: ChildNode[], marks: Omit<NoteText, 'text'> = {}): NoteText[] =>
  nodes.flatMap((node): NoteText[] => {
    if (isText(node))
      return node.data ? [{ text: node.data.replace(/\s*\n\s*/g, ' '), ...marks }] : [];
    if (!isTag(node) || node.name === 'mx-reply') return [];
    if (node.name === 'br') return [];
    const own = { ...marks };
    if (node.name === 'strong' || node.name === 'b') own.bold = true;
    if (node.name === 'em' || node.name === 'i') own.italic = true;
    return readInline(node.children as ChildNode[], own);
  });

const asBlock = (type: NoteBlockType, children: NoteText[]): NoteBlock => {
  const [first, ...rest] = children;
  if (type === 'item' && first) {
    const box = /^\s*([☐☑☒])\s?/.exec(first.text);
    if (box) {
      return {
        type: 'check',
        ...(box[1] !== '☐' && { done: true as const }),
        children: [{ ...first, text: first.text.slice(box[0].length) }, ...rest],
      };
    }
  }
  return { type, children: children.length > 0 ? children : [{ text: '' }] };
};

const readBlocks = (nodes: ChildNode[]): NoteBlock[] => {
  const blocks: NoteBlock[] = [];
  let loose: ChildNode[] = [];
  const close = () => {
    const children = readInline(loose);
    if (children.some(({ text }) => text.trim())) blocks.push(asBlock('paragraph', children));
    loose = [];
  };
  nodes.forEach((node) => {
    if (!isTag(node)) {
      loose.push(node);
      return;
    }
    const inside = node.children as ChildNode[];
    if (node.name === 'br') close();
    else if (HEADINGS.includes(node.name)) {
      close();
      blocks.push(asBlock('heading', readInline(inside)));
    } else if (node.name === 'li') {
      close();
      const nested = inside.filter((child) => isTag(child) && /^[uo]l$/.test(child.name));
      blocks.push(asBlock('item', readInline(inside.filter((child) => !nested.includes(child)))));
      blocks.push(...readBlocks(nested));
    } else if (node.name === 'p') {
      close();
      // One paragraph of another app may hold several lines.
      const lines = readBlocks(inside);
      blocks.push(...(lines.length > 0 ? lines : [emptyBlock()]));
    } else if (['ul', 'ol', 'div', 'blockquote', 'pre'].includes(node.name)) {
      close();
      blocks.push(...readBlocks(inside));
    } else loose.push(node);
  });
  close();
  return blocks;
};

const readPlain = (body: string): NoteBlock[] =>
  body.split('\n').map((line) => asBlock('paragraph', line ? [{ text: line }] : []));

export const isNoteContent = (content: unknown): boolean => {
  const data = (content as Record<string, unknown> | undefined)?.[NOTE_KEY];
  return typeof data === 'object' && (data as { version?: unknown } | null)?.version === VERSION;
};

/** The page in a message, whichever app wrote it last. */
export const readNote = (content: IContent): NoteDoc => {
  const { format, formatted_body: html, body } = content;
  const all =
    format === HTML_FORMAT && typeof html === 'string'
      ? readBlocks(parse(html) as unknown as ChildNode[])
      : readPlain(typeof body === 'string' ? body : '');
  const [first, ...blocks] = all;
  const data = content[NOTE_KEY] as { untitled?: unknown } | undefined;
  return {
    title: data?.untitled === true || !first ? '' : blockText(first).trim(),
    blocks: blocks.length > 0 ? blocks : [emptyBlock()],
  };
};

/** One line of what a page says, under its title in the list. */
export const noteExcerpt = ({ blocks }: NoteDoc): string =>
  blocks
    .map((block) => blockText(block).trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);

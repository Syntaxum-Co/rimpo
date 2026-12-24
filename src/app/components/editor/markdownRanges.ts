import { Descendant, Path, Range, Text } from 'slate';
import { MarkdownStyle, scanBlockMD, scanInlineMD, MASK } from '../../plugins/markdown';
import { BlockType } from './types';
import { CustomElement, FormattedText } from './slate';

/** A piece of the editor's text that is Markdown, with its styles separated by spaces. */
export type MarkdownRange = Range & { markdown: string };

const isFormatted = (node: FormattedText): boolean =>
  Object.entries(node).some(([key, value]) => key !== 'text' && !!value);

type Place = { path: Path; start: number; end: number };

const addRange = (
  ranges: MarkdownRange[],
  path: Path,
  start: number,
  end: number,
  styles: MarkdownStyle[]
) => {
  if (start >= end) return;
  ranges.push({
    anchor: { path, offset: start },
    focus: { path, offset: end },
    markdown: styles.join(' '),
  });
};

/** What a child of a line puts in the text the rules read: see `toMatrixCustomHTML`. */
const childText = (node: Descendant): string => {
  if (Text.isText(node)) return isFormatted(node) ? MASK : node.text;
  if (node.type === BlockType.Emoticon && !node.key.startsWith('mxc://')) return node.key;
  if (node.type === BlockType.Command) return `/${node.command}`;
  return MASK;
};

const lineRanges = (lines: CustomElement[], firstIndex: number): MarkdownRange[] => {
  const ranges: MarkdownRange[] = [];
  const places: Place[] = [];
  let text = '';
  lines.forEach((line, lineIndex) => {
    line.children.forEach((child, childIndex) => {
      const start = text.length;
      text += childText(child);
      if (Text.isText(child) && !isFormatted(child))
        places.push({ path: [firstIndex + lineIndex, childIndex], start, end: text.length });
    });
    text += '\n';
  });

  let next = 0;
  scanBlockMD(text, 0, (start, end, styles) => {
    while (next < places.length && places[next].end <= start) next += 1;
    for (let i = next; i < places.length && places[i].start < end; i += 1) {
      const { path, start: placeStart, end: placeEnd } = places[i];
      addRange(
        ranges,
        path,
        Math.max(start, placeStart) - placeStart,
        Math.min(end, placeEnd) - placeStart,
        styles
      );
    }
  });
  return ranges;
};

/** Blocks made with the toolbar take Markdown inside each of their texts. */
const blockRanges = (node: Descendant, path: Path): MarkdownRange[] => {
  if (Text.isText(node)) {
    const ranges: MarkdownRange[] = [];
    if (!isFormatted(node))
      scanInlineMD(node.text, 0, [], (start, end, styles) =>
        addRange(ranges, path, start, end, styles)
      );
    return ranges;
  }
  switch (node.type) {
    case BlockType.Heading:
    case BlockType.BlockQuote:
    case BlockType.QuoteLine:
    case BlockType.OrderedList:
    case BlockType.UnorderedList:
    case BlockType.ListItem:
      return node.children.flatMap((child, index) => blockRanges(child, [...path, index]));
    default:
      return [];
  }
};

/** Every piece of Markdown in the editor, as `toMatrixCustomHTML` will send it. */
export const getMarkdownRanges = (children: Descendant[]): MarkdownRange[] => {
  const ranges: MarkdownRange[] = [];
  let index = 0;
  while (index < children.length) {
    const lines: CustomElement[] = [];
    let node = children[index + lines.length];
    while (node && !Text.isText(node) && node.type === BlockType.Paragraph) {
      lines.push(node);
      node = children[index + lines.length];
    }
    if (lines.length > 0) {
      ranges.push(...lineRanges(lines, index));
      index += lines.length;
    } else {
      ranges.push(...blockRanges(children[index], [index]));
      index += 1;
    }
  }
  return ranges;
};

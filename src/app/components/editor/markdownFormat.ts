import { Editor, Element, Node, NodeEntry, Path, Point, Range, Text, Transforms } from 'slate';
import { BlockType } from './types';

export type MarkdownSymbol = '**' | '*' | '~~' | '`' | '||';

const SYMBOLS = '*_~`|';

const textAt = (editor: Editor, { path }: Point): string => (Node.get(editor, path) as Text).text;

const move = (point: Point, by: number): Point => ({ ...point, offset: point.offset + by });

const mirror = (symbols: string): string => Array.from(symbols).reverse().join('');

/** The part of each selected line that a format goes around: no spaces or symbols at its ends. */
const selectedParts = (editor: Editor): Range[] => {
  const { selection } = editor;
  if (!selection || Range.isCollapsed(selection)) return [];
  const lines = Array.from(
    Editor.nodes(editor, {
      match: (node, path) =>
        path.length === 1 && Element.isElement(node) && node.type === BlockType.Paragraph,
    })
  );
  return lines.flatMap(([, path]: NodeEntry) => {
    const line = Range.intersection(selection, Editor.range(editor, path));
    if (!line) return [];
    let [start, end] = Range.edges(line);
    const first = () => textAt(editor, start)[start.offset] ?? '';
    const last = () => textAt(editor, end)[end.offset - 1] ?? '';
    const isOpen = () => !Path.equals(start.path, end.path) || start.offset < end.offset;
    while (isOpen() && /^\s$/.test(first())) start = move(start, 1);
    while (isOpen() && /^\s$/.test(last())) end = move(end, -1);
    while (isOpen() && first() !== '' && SYMBOLS.includes(first()) && first() === last()) {
      start = move(start, 1);
      if (!isOpen()) return [];
      end = move(end, -1);
    }
    // Symbols of which only one side is selected, as at the ends of the lines in the middle.
    const before = textAt(editor, start).slice(0, start.offset);
    const after = textAt(editor, end).slice(end.offset);
    if (Path.equals(start.path, end.path)) {
      const text = textAt(editor, start).slice(start.offset, end.offset);
      const opening = text.match(/^[*_~`|]+/)?.[0] ?? '';
      const closing = text.match(/[*_~`|]+$/)?.[0] ?? '';
      if (closing && before.endsWith(mirror(closing))) end = move(end, -closing.length);
      else if (opening && after.startsWith(mirror(opening))) start = move(start, opening.length);
    }
    return isOpen() ? [{ anchor: start, focus: end }] : [];
  });
};

/** Whether the symbol is on both sides of the part. "***" is "**" and "*" together. */
const isWrapped = (editor: Editor, { anchor, focus }: Range, symbol: MarkdownSymbol): boolean => {
  const before = textAt(editor, anchor).slice(0, anchor.offset);
  const after = textAt(editor, focus).slice(focus.offset);
  const [char] = symbol;
  let count = 0;
  while (before[before.length - 1 - count] === char && after[count] === char) count += 1;
  return symbol === '*' ? count % 2 === 1 : count >= symbol.length;
};

export const isMarkdownActive = (editor: Editor, symbol: MarkdownSymbol): boolean => {
  const parts = selectedParts(editor);
  return parts.length > 0 && parts.every((part) => isWrapped(editor, part, symbol));
};

/** Puts the symbol around the selected text, on each of its lines, or takes it away. */
export const toggleMarkdown = (editor: Editor, symbol: MarkdownSymbol) => {
  const active = isMarkdownActive(editor, symbol);
  const refs = selectedParts(editor).map((part) =>
    Editor.rangeRef(editor, part, { affinity: 'inward' })
  );
  if (refs.length === 0) return;

  Editor.withoutNormalizing(editor, () => {
    refs.forEach(({ current }) => {
      if (!current || (!active && isWrapped(editor, current, symbol))) return;
      const { anchor, focus } = current;
      if (active) {
        const size = symbol.length;
        Transforms.delete(editor, { at: { anchor: focus, focus: move(focus, size) } });
        Transforms.delete(editor, { at: { anchor: move(anchor, -size), focus: anchor } });
      } else {
        Transforms.insertText(editor, symbol, { at: focus });
        Transforms.insertText(editor, symbol, { at: anchor });
      }
    });
  });
  const parts = refs.map((ref) => ref.unref());
  const anchor = parts[0]?.anchor;
  const focus = parts[parts.length - 1]?.focus;
  if (anchor && focus) Transforms.select(editor, { anchor, focus });
};

import { useCallback, useRef, useState } from 'react';
import { Descendant, Editor, Node, NodeEntry, Path, Text } from 'slate';
import { ReactEditor } from 'slate-react';
import { getMarkdownRanges, MarkdownRange } from './markdownRanges';

/** Moves an offset of the old text to the new one. What is typed at the end of a piece joins it. */
const mapOffset = (offset: number, from: string, to: string): number => {
  const longest = Math.min(from.length, to.length);
  let start = 0;
  while (start < longest && from[start] === to[start]) start += 1;
  let tail = 0;
  while (tail < longest - start && from[from.length - 1 - tail] === to[to.length - 1 - tail])
    tail += 1;
  if (offset < start) return offset;
  if (offset >= from.length - tail) return offset + to.length - from.length;
  return Math.min(offset, to.length - tail);
};

type Shown = { children: Descendant[]; ranges: MarkdownRange[]; held: boolean };

/**
 * The pieces to show while an IME writes a word in a line: that line keeps the pieces it had,
 * which follow the text. New pieces would replace the DOM text the keyboard is writing in, and
 * Android keyboards then lose, repeat or misplace letters.
 */
export const holdLine = (
  shown: { children: Descendant[]; ranges: MarkdownRange[] },
  children: Descendant[],
  ranges: MarkdownRange[],
  line: number
): MarkdownRange[] | undefined => {
  if (shown.children.length !== children.length) return undefined;
  const before = Array.from(Node.texts(shown.children[line]));
  const after = Array.from(Node.texts(children[line]));
  if (before.length !== after.length) return undefined;

  const kept = shown.ranges
    .filter((range) => range.anchor.path[0] === line)
    .flatMap((range) => {
      const { path } = range.anchor;
      const index = before.findIndex(([, textPath]) => Path.equals(textPath, path.slice(1)));
      if (index < 0) return [];
      const from = before[index][0].text;
      const to = after[index][0].text;
      const start = mapOffset(range.anchor.offset, from, to);
      const end = mapOffset(range.focus.offset, from, to);
      if (start >= end) return [];
      return [{ ...range, anchor: { path, offset: start }, focus: { path, offset: end } }];
    });
  return ranges.filter((range) => range.anchor.path[0] !== line).concat(kept);
};

/**
 * Styles the Markdown in an editor while it is typed. The text itself never changes: Slate only
 * draws its pieces with a `markdown` property, which `RenderLeaf` turns into a style.
 */
export const useMarkdownDecorate = (editor: Editor, enabled: boolean) => {
  const shown = useRef<Shown>();
  const [update, setUpdate] = useState(0);

  const decorate = useCallback(
    ([node]: NodeEntry): MarkdownRange[] => {
      if (!enabled || Text.isText(node) || !Editor.isEditor(node)) return [];
      const { children, selection } = editor;
      const composing = ReactEditor.isComposing(editor);
      const last = shown.current;
      if (!last || last.children !== children || (last.held && !composing)) {
        const ranges = getMarkdownRanges(children);
        const held =
          composing && last && selection
            ? holdLine(last, children, ranges, selection.anchor.path[0])
            : undefined;
        shown.current = { children, ranges: held ?? ranges, held: !!held };
      }
      // Slate adds its own to this array.
      return [...(shown.current?.ranges ?? [])];
    },
    // `update` draws the text again once a composition has ended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, enabled, update]
  );

  const handleCompositionEnd = useCallback(() => {
    // Slate's Android input counts as composing for 25 ms more.
    window.setTimeout(() => {
      if (shown.current?.held) setUpdate((count) => count + 1);
    }, 50);
  }, []);

  return { decorate, handleCompositionEnd };
};

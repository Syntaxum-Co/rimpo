import { Editor, Element, Node, Path, Range, Transforms } from 'slate';
import { BlockType } from './types';

const LIST_PREFIX_REG = /^( *)([-*]|(\d{1,2})\.)( +)/;
const FENCE_REG = /^`{3,}/;

const isInCodeFence = (editor: Editor, line: number): boolean => {
  const fences = editor.children
    .slice(0, line)
    .filter((node) => FENCE_REG.test(Node.string(node))).length;
  return fences % 2 === 1;
};

/**
 * Starts a line below a Markdown list item, with the next item's symbol already there. In an
 * item without text it takes the symbol away instead, which ends the list.
 *
 * @returns Whether it did; otherwise the line has to be broken as usual.
 */
export const continueList = (editor: Editor): boolean => {
  const { selection } = editor;
  if (!selection || Range.isExpanded(selection)) return false;
  const path = selection.anchor.path.slice(0, 1);
  const [line] = Editor.node(editor, path);
  if (!Element.isElement(line) || line.type !== BlockType.Paragraph) return false;

  const start = Editor.start(editor, path);
  const [prefix, indent, symbol, number, space] =
    Node.string(line.children[0]).match(LIST_PREFIX_REG) ?? [];
  if (prefix === undefined) return false;
  const isFirstText = Path.equals(selection.anchor.path, start.path);
  if (isFirstText && selection.anchor.offset < prefix.length) return false;
  if (isInCodeFence(editor, path[0])) return false;

  if (line.children.length === 1 && Node.string(line).trim() === prefix.trim()) {
    Transforms.delete(editor, { at: Editor.range(editor, path) });
    return true;
  }
  const next = number ? Number(number) + 1 : undefined;
  if (next && next > 99) return false;
  Transforms.splitNodes(editor, { always: true });
  Transforms.insertText(editor, `${indent}${next ? `${next}.` : symbol}${space}`);
  return true;
};

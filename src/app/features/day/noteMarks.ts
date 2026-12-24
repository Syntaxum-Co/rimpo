import { Descendant, Editor, Element, Node, Path, Point, Range, Transforms } from 'slate';
import { NoteBlock, NoteBlockType, NoteText } from './noteDoc';

/*
 * A page in the editor is its blocks as they are: one level, with bold and italic. The app's
 * Slate types describe the composer's blocks, so this module is where the two meet.
 */
export const toEditor = (blocks: NoteBlock[]): Descendant[] =>
  JSON.parse(JSON.stringify(blocks)) as Descendant[];

export const fromEditor = (value: Descendant[]): NoteBlock[] =>
  (value as unknown as NoteBlock[]).map(({ type, done, children }) => ({
    type,
    ...(done && { done }),
    children: children.map(({ text, bold, italic }: NoteText) => ({
      text,
      ...(bold && { bold }),
      ...(italic && { italic }),
    })),
  }));

export const asBlock = (node: Node): NoteBlock => node as unknown as NoteBlock;
export const asNode = (block: NoteBlock): Node => block as unknown as Node;

/** Puts other text in the page, with the cursor where it was as far as that place still exists. */
export const replaceText = (editor: Editor, value: Descendant[]) => {
  const changed = editor;
  const { selection } = changed;
  changed.children = value;
  if (!selection) return;
  const { path, offset } = selection.focus;
  const end = Node.has(editor, path) ? Editor.end(editor, path) : Editor.end(editor, []);
  const point = Path.equals(end.path, path) ? { path, offset: Math.min(offset, end.offset) } : end;
  changed.selection = { anchor: point, focus: point };
};

const setBlock = (editor: Editor, type: NoteBlockType, at?: Path) => {
  const options = at ? { at } : undefined;
  Transforms.unsetNodes(editor, 'done' as never, options);
  Transforms.setNodes(editor, { type } as never, options);
};

/** The block the cursor is in. */
export const currentBlock = (editor: Editor): [NoteBlock, Path] | undefined => {
  if (!editor.selection) return undefined;
  const [match] = Editor.nodes(editor, {
    at: Range.start(editor.selection),
    match: (node) => Element.isElement(node),
  });
  return match && [asBlock(match[0]), match[1]];
};

/** Makes the chosen lines this kind, or plain when they already are. */
export const toggleBlock = (editor: Editor, type: NoteBlockType) => {
  setBlock(editor, currentBlock(editor)?.[0].type === type ? 'paragraph' : type);
};

export type NoteMark = 'bold' | 'italic';
export const hasMark = (editor: Editor, mark: NoteMark): boolean =>
  !!editor.selection && Editor.marks(editor)?.[mark] === true;
export const toggleMark = (editor: Editor, mark: NoteMark) => {
  if (hasMark(editor, mark)) Editor.removeMark(editor, mark);
  else Editor.addMark(editor, mark, true);
};

export const setDone = (editor: Editor, path: Path, done: boolean) => {
  if (done) Transforms.setNodes(editor, { done: true } as never, { at: path });
  else Transforms.unsetNodes(editor, 'done' as never, { at: path });
};

const SHORTCUTS: Record<string, NoteBlockType> = {
  '#': 'heading',
  '##': 'heading',
  '-': 'item',
  '*': 'item',
  '[]': 'check',
  '[ ]': 'check',
};

/** What is typed at the start of a line and a space make it a title, an item or a box. */
const shortcut = (editor: Editor): boolean => {
  const { selection } = editor;
  const current = currentBlock(editor);
  if (!selection || !Range.isCollapsed(selection) || current?.[0].type !== 'paragraph') {
    return false;
  }
  const range = { anchor: Editor.start(editor, current[1]), focus: selection.anchor };
  const type = SHORTCUTS[Editor.string(editor, range)];
  if (!type) return false;
  Transforms.delete(editor, { at: range });
  setBlock(editor, type, current[1]);
  return true;
};

/** Blocks that go on with the next line, as a list does. */
const GOES_ON: NoteBlockType[] = ['item', 'check'];

export const withNotes = <T extends Editor>(editor: T): T => {
  const { insertText, deleteBackward, normalizeNode } = editor;
  const changed = editor;

  changed.insertText = (text, options) => {
    if (text === ' ' && shortcut(editor)) return;
    // Some keyboards write the mark and the space together.
    if (text.endsWith(' ') && text.length > 1 && SHORTCUTS[text.slice(0, -1)]) {
      insertText(text.slice(0, -1), options);
      if (shortcut(editor)) return;
      insertText(' ', options);
      return;
    }
    insertText(text, options);
  };

  changed.insertBreak = () => {
    const current = currentBlock(editor);
    if (!current) return;
    const [block, path] = current;
    if (GOES_ON.includes(block.type) && Editor.string(editor, path) === '') {
      setBlock(editor, 'paragraph', path);
      return;
    }
    Transforms.splitNodes(editor, { always: true });
    const added = currentBlock(editor);
    if (!added) return;
    // A new line of a list starts unticked; after a title comes plain text.
    if (block.done) setDone(editor, added[1], false);
    if (block.type === 'heading') setBlock(editor, 'paragraph', added[1]);
  };
  changed.insertSoftBreak = changed.insertBreak;

  changed.deleteBackward = (unit) => {
    const { selection } = editor;
    const current = currentBlock(editor);
    if (
      selection &&
      Range.isCollapsed(selection) &&
      current &&
      current[0].type !== 'paragraph' &&
      Point.equals(selection.anchor, Editor.start(editor, current[1]))
    ) {
      setBlock(editor, 'paragraph', current[1]);
      return;
    }
    deleteBackward(unit);
  };

  // Text only: what comes from elsewhere keeps its lines and loses its looks.
  changed.insertData = (data) => {
    const text = data.getData('text/plain');
    if (!text) return;
    text.split(/\r\n|\r|\n/).forEach((line, index) => {
      if (index > 0) changed.insertBreak();
      if (line) insertText(line);
    });
  };

  changed.normalizeNode = (entry, options) => {
    const [node, path] = entry;
    if (path.length === 0 && Editor.isEditor(node) && node.children.length === 0) {
      Transforms.insertNodes(editor, { type: 'paragraph', children: [{ text: '' }] } as never, {
        at: [0],
      });
      return;
    }
    normalizeNode(entry, options);
  };
  return changed;
};

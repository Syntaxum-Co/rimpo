import { beforeEach, describe, expect, it } from 'vitest';
import { createEditor, Editor, Transforms } from 'slate';
import type { NoteBlock } from './noteDoc';
import { fromEditor, setDone, toEditor, toggleBlock, toggleMark, withNotes } from './noteMarks';

let editor: Editor;
const start = (blocks: NoteBlock[]) => {
  editor = withNotes(createEditor() as Editor);
  editor.children = toEditor(blocks);
  Transforms.select(editor, Editor.end(editor, []));
};
const type = (text: string) => [...text].forEach((letter) => editor.insertText(letter));
const now = () =>
  fromEditor(editor.children).map((block) => [
    block.type,
    block.children.map(({ text }) => text).join(''),
    ...(block.done ? ['done'] : []),
  ]);

describe('the note editor', () => {
  beforeEach(() => start([{ type: 'paragraph', children: [{ text: '' }] }]));

  it('makes titles, items and boxes from what starts a line', () => {
    type('# Plan');
    editor.insertBreak();
    type('- one');
    editor.insertBreak();
    type('two');
    editor.insertBreak();
    editor.insertBreak();
    type('[] box');
    expect(now()).toEqual([
      ['heading', 'Plan'],
      ['item', 'one'],
      ['item', 'two'],
      ['check', 'box'],
    ]);
  });

  it('keeps the words already on the line', () => {
    start([{ type: 'paragraph', children: [{ text: 'milk' }] }]);
    Transforms.select(editor, Editor.start(editor, []));
    editor.insertText('- ');
    expect(now()).toEqual([['item', 'milk']]);
  });

  it('starts the next box unticked and goes back to plain text', () => {
    start([{ type: 'check', done: true, children: [{ text: 'done' }] }]);
    editor.insertBreak();
    expect(now()).toEqual([
      ['check', 'done', 'done'],
      ['check', ''],
    ]);
    editor.deleteBackward('character');
    expect(now()[1]).toEqual(['paragraph', '']);
  });

  it('unticks and changes kinds', () => {
    start([{ type: 'check', done: true, children: [{ text: 'a' }] }]);
    setDone(editor, [0], false);
    expect(now()).toEqual([['check', 'a']]);
    toggleBlock(editor, 'check');
    expect(now()).toEqual([['paragraph', 'a']]);
  });

  it('marks words and pastes lines as text', () => {
    toggleMark(editor, 'bold');
    type('b');
    expect(fromEditor(editor.children)[0].children).toEqual([{ text: 'b', bold: true }]);
    start([{ type: 'item', children: [{ text: '' }] }]);
    editor.insertData({ getData: () => 'x\r\ny' } as unknown as DataTransfer);
    expect(now()).toEqual([
      ['item', 'x'],
      ['item', 'y'],
    ]);
  });
});

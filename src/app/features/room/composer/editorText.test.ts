import { describe, expect, it } from 'vitest';
import { createEditor, Editor, Transforms } from 'slate';
import type { MatrixClient } from 'matrix-js-sdk';
import { createMentionElement } from '../../../components/editor/utils';
import { withNewText } from '../scheduled/scheduledText';
import { appendText, insertText, readEditorText, textToEditorInput } from './editorText';

const VOID = ['mention', 'emoticon', 'link', 'command'];
const editorWith = (text = ''): Editor => {
  const editor = createEditor();
  const { isInline } = editor;
  editor.isInline = (element) => VOID.includes(element.type) || isInline(element);
  editor.isVoid = editor.isInline;
  editor.children = [{ type: 'paragraph', children: [{ text }] }] as Editor['children'];
  return editor;
};

describe('putting text into the editor', () => {
  it('goes where the cursor is and keeps what was typed', () => {
    const editor = editorWith('Hello ! Bye');
    Transforms.select(editor, { path: [0, 0], offset: 6 });
    insertText(editor, { body: 'Ana', formatted_body: '<strong>Ana</strong>' }, true);
    expect(readEditorText(editor, true)).toMatchObject({
      formatted_body: 'Hello <strong>Ana</strong>! Bye',
    });
  });

  it('keeps selected text, and goes to the end without a cursor', () => {
    const editor = editorWith('One two');
    Transforms.select(editor, {
      anchor: { path: [0, 0], offset: 0 },
      focus: { path: [0, 0], offset: 3 },
    });
    insertText(editor, { body: '!' }, true);
    expect(readEditorText(editor, true)?.body).toBe('One! two');

    const other = editorWith('One ');
    insertText(other, { body: 'two\nthree' }, true);
    expect(readEditorText(other, true)?.body).toBe('One two\nthree');
  });

  it('starts a new line when put below other text', () => {
    const editor = editorWith('Draft');
    appendText(editor, { body: 'Kept' }, true);
    expect(readEditorText(editor, true)?.body).toBe('Draft\nKept');
    const empty = editorWith();
    appendText(empty, { body: 'Kept' }, true);
    expect(readEditorText(empty, true)?.body).toBe('Kept');
  });

  it('reads nothing from an empty editor', () => {
    expect(readEditorText(editorWith('  '), true)).toBeUndefined();
  });
});

describe('new text for a scheduled message', () => {
  const mx = { getUserId: () => '@me:x' } as unknown as MatrixClient;
  const relation = { rel_type: 'm.thread', event_id: '$root' };

  it('keeps the thread and the author replied to, and reads the other mentions again', () => {
    const editor = editorWith('See you ');
    Transforms.select(editor, Editor.end(editor, []));
    Transforms.insertNodes(editor, createMentionElement('@new:x', '@New', false));
    const content = {
      msgtype: 'm.text',
      body: 'Old',
      format: 'org.matrix.custom.html',
      formatted_body: '<a href="https://matrix.to/#/%40old%3Ax">Old</a>',
      'm.mentions': { user_ids: ['@old:x', '@author:x'] },
      'm.relates_to': relation,
    };
    const next = withNewText(mx, '!r:x', content, editor, true);
    expect(next?.['m.mentions']).toEqual({ user_ids: ['@author:x', '@new:x'] });
    expect(next?.['m.relates_to']).toEqual(relation);
    expect(next?.formatted_body).toContain('@new:x');
  });

  it('drops the old formatting when the new text has none', () => {
    const content = { msgtype: 'm.text', body: 'Old', format: 'x', formatted_body: '<b>Old</b>' };
    const next = withNewText(mx, '!r:x', content, editorWith('New'), true);
    expect(next).toEqual({ msgtype: 'm.text', body: 'New', 'm.mentions': {} });
  });
});

it('does not take scripts from HTML that was stored elsewhere', () => {
  const input = JSON.stringify(
    textToEditorInput({ body: 'a', formatted_body: '<img src=x onerror=alert(1)><b>a</b>' }, true)
  );
  expect(input).not.toContain('onerror');
});

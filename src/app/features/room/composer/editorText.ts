import { Descendant, Editor, Transforms } from 'slate';
import { htmlToEditorInput, plainToEditorInput } from '../../../components/editor/input';
import {
  customHtmlEqualsPlainText,
  toMatrixCustomHTML,
  toPlainText,
  trimCustomHtml,
} from '../../../components/editor/output';
import { isEmptyEditor } from '../../../components/editor/utils';
import { trimReplyFromBody, trimReplyFromFormattedBody } from '../../../utils/room';

/** Text as a message carries it: plain, and as HTML when it has formatting or mentions. */
export type WrittenText = { body: string; formatted_body?: string };

/** What an editor holds, or undefined when it is empty. */
export const readEditorText = (editor: Editor, isMarkdown: boolean): WrittenText | undefined => {
  const body = toPlainText(editor.children, isMarkdown).trim();
  if (body === '') return undefined;
  const html = trimCustomHtml(
    toMatrixCustomHTML(editor.children, {
      allowTextFormatting: true,
      allowBlockMarkdown: isMarkdown,
      allowInlineMarkdown: isMarkdown,
    })
  );
  return customHtmlEqualsPlainText(html, body) ? { body } : { body, formatted_body: html };
};

/** The text as editor nodes. The HTML may come from anywhere: it is sanitized on the way. */
export const textToEditorInput = (
  { body, formatted_body: html }: WrittenText,
  isMarkdown: boolean
): Descendant[] =>
  html
    ? htmlToEditorInput(trimReplyFromFormattedBody(html), isMarkdown)
    : plainToEditorInput(trimReplyFromBody(body), isMarkdown);

/** Puts text where the cursor is, or at the end, and keeps everything already written. */
export const insertText = (editor: Editor, text: WrittenText, isMarkdown: boolean) => {
  Transforms.select(editor, Editor.end(editor, editor.selection ?? []));
  Transforms.insertFragment(editor, textToEditorInput(text, isMarkdown));
};

/** Puts text below what is already written. */
export const appendText = (editor: Editor, text: WrittenText, isMarkdown: boolean) => {
  Transforms.select(editor, Editor.end(editor, []));
  if (!isEmptyEditor(editor)) Transforms.splitNodes(editor, { always: true });
  insertText(editor, text, isMarkdown);
};

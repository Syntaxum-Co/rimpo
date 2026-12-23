import { IContent, MatrixClient } from 'matrix-js-sdk';
import { Editor } from 'slate';
import { getMentions } from '../../../components/editor/output';
import { getMentionContent } from '../../../utils/room';
import { readEditorText, WrittenText } from '../composer/editorText';

/** The text of a scheduled message, for an editor. Its content comes from the server. */
export const writtenText = (content: IContent): WrittenText => ({
  body: typeof content.body === 'string' ? content.body : '',
  ...(typeof content.formatted_body === 'string' && { formatted_body: content.formatted_body }),
});

const pillIds = (html: unknown): string[] =>
  typeof html === 'string'
    ? Array.from(html.matchAll(/matrix\.to\/#\/([^"'?/]+)/g), ([, id]) => {
        try {
          return decodeURIComponent(id);
        } catch {
          return id;
        }
      })
    : [];

/**
 * A scheduled message with new text. What it replies to, its thread and the rest stay. People who
 * are mentioned without being named in the text, as the author of the message replied to, stay
 * mentioned; the others are read from the new text.
 */
export const withNewText = (
  mx: MatrixClient,
  roomId: string,
  content: IContent,
  editor: Editor,
  isMarkdown: boolean
): IContent | undefined => {
  const text = readEditorText(editor, isMarkdown);
  if (!text) return undefined;
  const named = pillIds(content.formatted_body);
  const before: unknown = content['m.mentions']?.user_ids;
  const kept = (Array.isArray(before) ? before : []).filter(
    (id): id is string => typeof id === 'string' && !named.includes(id)
  );
  const mentions = getMentions(mx, roomId, editor);
  const next: IContent = { ...content, body: text.body };
  delete next.format;
  delete next.formatted_body;
  if (text.formatted_body) {
    next.format = 'org.matrix.custom.html';
    next.formatted_body = text.formatted_body;
  }
  return {
    ...next,
    'm.mentions': getMentionContent(
      Array.from(new Set([...kept, ...Array.from(mentions.users)])),
      mentions.room
    ),
  };
};

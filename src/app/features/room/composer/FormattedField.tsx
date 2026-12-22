import React, { KeyboardEvent, useEffect, useRef } from 'react';
import { Editor, Transforms } from 'slate';
import { ReactEditor } from 'slate-react';
import { isKeyHotkey } from 'is-hotkey';
import { CustomEditor } from '../../../components/editor';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { mobileOrTablet } from '../../../utils/user-agent';
import { textToEditorInput, WrittenText } from './editorText';
import * as css from './ComposerPanel.css';

type FormattedFieldProps = {
  editor: Editor;
  /** The text it starts with. */
  initial?: WrittenText;
  placeholder: string;
  onChange: () => void;
  /** Ctrl or Command with Enter; Enter alone starts a new line. */
  onSubmit: () => void;
};

/** A field of a form that takes text with formatting, as the message field does. */
export function FormattedField({
  editor,
  initial,
  placeholder,
  onChange,
  onSubmit,
}: FormattedFieldProps) {
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  const start = useRef({ initial, isMarkdown });

  useEffect(() => {
    const { initial: text, isMarkdown: markdown } = start.current;
    // Selected first, so that running this twice doesn't write it twice.
    Transforms.select(editor, Editor.range(editor, []));
    if (text) Transforms.insertFragment(editor, textToEditorInput(text, markdown));
    if (!mobileOrTablet()) ReactEditor.focus(editor);
  }, [editor]);

  return (
    <CustomEditor
      className={css.TextField}
      editor={editor}
      placeholder={placeholder}
      maxHeight="30vh"
      onChange={onChange}
      onKeyDown={(evt: KeyboardEvent) => {
        if (!isKeyHotkey('mod+enter', evt)) return;
        evt.preventDefault();
        onSubmit();
      }}
    />
  );
}

/* eslint-disable no-param-reassign */
import React, {
  ClipboardEventHandler,
  KeyboardEventHandler,
  ReactNode,
  forwardRef,
  memo,
  useCallback,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { Box, Scroll, Text } from 'folds';
import { Descendant, Editor, createEditor } from 'slate';
import {
  Slate,
  Editable,
  withReact,
  RenderLeafProps,
  RenderElementProps,
  RenderPlaceholderProps,
} from 'slate-react';
import {
  EDITOR_TO_PENDING_ACTION,
  EDITOR_TO_PENDING_DIFFS,
  EDITOR_TO_PENDING_SELECTION,
} from 'slate-dom';
import { withHistory } from 'slate-history';
import { flushSync } from 'react-dom';
import { isKeyHotkey } from 'is-hotkey';
import { BlockType } from './types';
import { RenderElement, RenderLeaf } from './Elements';
import { CustomElement } from './slate';
import * as css from './Editor.css';
import { toggleKeyboardShortcut } from './keyboard';
import { continueList } from './listContinuation';
import { useMarkdownDecorate } from './useMarkdownDecorate';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';

// Slate puts its own cursor back in the page each time this renders. Something else that changed in
// the composer must not do that while the cursor is on its way to where the person tapped.
const Field = memo(Editable);

// Slate tracks nodes by object identity, so every editor needs its own initial nodes:
// a shared array breaks the room composer as soon as a thread composer mounts.
const createInitialValue = (): CustomElement[] => [
  {
    type: BlockType.Paragraph,
    children: [{ text: '' }],
  },
];

const withInline = (editor: Editor): Editor => {
  const { isInline } = editor;

  editor.isInline = (element) =>
    [BlockType.Mention, BlockType.Emoticon, BlockType.Link, BlockType.Command].includes(
      element.type
    ) || isInline(element);

  return editor;
};

const withVoid = (editor: Editor): Editor => {
  const { isVoid } = editor;

  editor.isVoid = (element) =>
    [BlockType.Mention, BlockType.Emoticon, BlockType.Command].includes(element.type) ||
    isVoid(element);

  return editor;
};

const isAndroid = (): boolean => /android/i.test(navigator.userAgent);

// On Android, slate-react drops what is typed between a change of the editor and its rendering,
// and React may put that rendering off: the first letter after a tap on the field got lost.
const withRenderAtOnce = (editor: Editor): Editor => {
  const { onChange } = editor;
  if (isAndroid()) {
    editor.onChange = (options) => flushSync(() => onChange(options));
  }
  return editor;
};

const withMarkdownLists = (editor: Editor, isMarkdown: () => boolean): Editor => {
  const { insertBreak } = editor;
  editor.insertBreak = () => {
    if (!isMarkdown() || !continueList(editor)) insertBreak();
  };
  return editor;
};

export const useEditor = (): Editor => {
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  const markdown = useRef(isMarkdown);
  markdown.current = isMarkdown;
  const [editor] = useState(() =>
    withMarkdownLists(
      withRenderAtOnce(withInline(withVoid(withReact(withHistory(createEditor()))))),
      () => markdown.current
    )
  );
  return editor;
};

export type EditorChangeHandler = (value: Descendant[]) => void;
type CustomEditorProps = {
  editableName?: string;
  className?: string;
  top?: ReactNode;
  bottom?: ReactNode;
  before?: ReactNode;
  after?: ReactNode;
  maxHeight?: string;
  editor: Editor;
  placeholder?: string;
  onKeyDown?: KeyboardEventHandler;
  onKeyUp?: KeyboardEventHandler;
  onChange?: EditorChangeHandler;
  onPaste?: ClipboardEventHandler;
};
export const CustomEditor = forwardRef<HTMLDivElement, CustomEditorProps>(
  (
    {
      editableName,
      className,
      top,
      bottom,
      before,
      after,
      maxHeight = '50vh',
      editor,
      placeholder,
      onKeyDown,
      onKeyUp,
      onChange,
      onPaste,
    },
    ref
  ) => {
    const renderElement = useCallback(
      (props: RenderElementProps) => <RenderElement {...props} />,
      []
    );

    const renderLeaf = useCallback((props: RenderLeafProps) => <RenderLeaf {...props} />, []);
    const [initialValue] = useState(createInitialValue);
    const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
    const { decorate, handleCompositionEnd } = useMarkdownDecorate(editor, isMarkdown);

    const handleKeydown: KeyboardEventHandler = useCallback(
      (evt) => {
        onKeyDown?.(evt);
        // Enter reaches the editor as a break. This one doesn't, so that pasted lines, which
        // Slate also breaks this way, get no list symbols of their own.
        if (isMarkdown && isKeyHotkey('shift+enter', evt) && continueList(editor)) {
          evt.preventDefault();
          return;
        }
        const shortcutToggled = toggleKeyboardShortcut(editor, evt);
        if (shortcutToggled) evt.preventDefault();
      },
      [editor, onKeyDown, isMarkdown]
    );

    // On Android, slate-react keeps a deletion for later, while it may still have to put the cursor
    // where the letter before it ended. That place is gone, so the cursor went to the start of the
    // line. With an action waiting it takes the deletion in at once, right after this.
    const handleInput = useCallback(() => {
      if (!EDITOR_TO_PENDING_DIFFS.get(editor)?.length || EDITOR_TO_PENDING_ACTION.get(editor))
        return;
      EDITOR_TO_PENDING_SELECTION.delete(editor);
      EDITOR_TO_PENDING_ACTION.set(editor, { run: () => undefined });
    }, [editor]);

    const renderPlaceholder = useCallback(
      ({ attributes, children }: RenderPlaceholderProps) => (
        <span
          {...attributes}
          // Slate sets its own opacity here, too faint to read; the class has ours.
          style={{ ...attributes.style, opacity: undefined }}
          className={css.EditorPlaceholderContainer}
        >
          {/* Inner component to style the actual text position and appearance */}
          <Text as="span" className={css.EditorPlaceholderTextVisual} truncate>
            {children}
          </Text>
        </span>
      ),
      []
    );

    return (
      <div className={classNames(css.Editor, className)} ref={ref}>
        <Slate editor={editor} initialValue={initialValue} onChange={onChange}>
          {top}
          <Box alignItems="Start">
            {before && (
              <Box className={css.EditorOptions} alignItems="Center" gap="100" shrink="No">
                {before}
              </Box>
            )}
            <Scroll
              className={css.EditorTextareaScroll}
              variant="SurfaceVariant"
              style={{ maxHeight }}
              size="300"
              visibility="Hover"
              hideTrack
            >
              <Field
                data-editable-name={editableName}
                className={css.EditorTextarea}
                placeholder={placeholder}
                renderPlaceholder={renderPlaceholder}
                decorate={decorate}
                renderElement={renderElement}
                renderLeaf={renderLeaf}
                onKeyDown={handleKeydown}
                onKeyUp={onKeyUp}
                onInput={handleInput}
                onCompositionEnd={handleCompositionEnd}
                onPaste={onPaste}
              />
            </Scroll>
            {after && (
              <Box className={css.EditorOptions} alignItems="Center" gap="100" shrink="No">
                {after}
              </Box>
            )}
          </Box>
          {bottom}
        </Slate>
      </div>
    );
  }
);

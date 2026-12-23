import React, { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { createEditor, Descendant, Editor, Transforms } from 'slate';
import { withHistory } from 'slate-history';
import {
  Editable,
  ReactEditor,
  RenderElementProps,
  RenderLeafProps,
  Slate,
  useSlate,
  useSlateStatic,
  withReact,
} from 'slate-react';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import { cleanTitle } from '../tasks/taskContent';
import { useDayLayers } from './layerState';
import { MAX_NOTE_TITLE, NoteBlockType } from './noteDoc';
import {
  asBlock,
  currentBlock,
  fromEditor,
  hasMark,
  NoteMark,
  setDone,
  toEditor,
  toggleBlock,
  toggleMark,
  withNotes,
} from './noteMarks';
import type { NoteSession, NoteSnapshot } from './noteSession';
import { useNoteSnapshot } from './useNotePages';
import * as dayCss from './Day.css';
import * as css from './Notes.css';

function Block({ attributes, children, element }: RenderElementProps) {
  const { t } = useTranslation();
  const editor = useSlateStatic();
  const { type, done } = asBlock(element);
  if (type === 'heading') {
    return (
      <h2 {...attributes} className={css.Heading}>
        {children}
      </h2>
    );
  }
  if (type === 'item') {
    return (
      <div {...attributes} className={css.Bullet} data-note-block="item">
        {children}
      </div>
    );
  }
  if (type === 'check') {
    return (
      <div
        {...attributes}
        className={classNames(css.Check, done && css.CheckDone)}
        data-note-block="check"
      >
        <span contentEditable={false}>
          <button
            type="button"
            role="checkbox"
            aria-checked={!!done}
            aria-label={
              Editor.string(editor, ReactEditor.findPath(editor, element)) || t('Day.notes.check')
            }
            className={css.Box}
            // Keeps the cursor, and the keyboard on phones, where they are.
            onMouseDown={(evt) => evt.preventDefault()}
            onClick={() => setDone(editor, ReactEditor.findPath(editor, element), !done)}
          >
            <span className={css.BoxMark}>{done && <Icon size="50" src={Icons.Check} />}</span>
          </button>
        </span>
        {children}
      </div>
    );
  }
  return (
    <p {...attributes} className={css.Paragraph}>
      {children}
    </p>
  );
}

function Leaf({ attributes, children, leaf }: RenderLeafProps) {
  return (
    <span
      {...attributes}
      style={{
        fontWeight: leaf.bold ? 700 : undefined,
        fontStyle: leaf.italic ? 'italic' : undefined,
      }}
    >
      {children}
    </span>
  );
}

function Tools() {
  const { t } = useTranslation();
  const editor = useSlate();
  const { open } = useDayLayers();
  const current = currentBlock(editor);
  const line = current ? cleanTitle(Editor.string(editor, current[1])) : '';
  const tool = (icon: IconSrc, name: string, on: boolean, use: () => void) => (
    <button
      key={name}
      type="button"
      className={dayCss.IconButton}
      aria-label={t(name)}
      title={t(name)}
      aria-pressed={on}
      onMouseDown={(evt) => evt.preventDefault()}
      onClick={() => {
        if (!editor.selection) Transforms.select(editor, Editor.end(editor, []));
        use();
        ReactEditor.focus(editor);
      }}
    >
      <Icon size="200" src={icon} />
    </button>
  );
  const block = (icon: IconSrc, name: string, type: NoteBlockType) =>
    tool(icon, name, current?.[0].type === type, () => toggleBlock(editor, type));
  const mark = (icon: IconSrc, name: string, which: NoteMark) =>
    tool(icon, name, hasMark(editor, which), () => toggleMark(editor, which));
  return (
    <div className={css.Tools} role="toolbar" aria-label={t('Day.notes.tools')}>
      {block(Icons.Heading1, 'Day.notes.heading', 'heading')}
      {mark(Icons.Bold, 'Day.notes.bold', 'bold')}
      {mark(Icons.Italic, 'Day.notes.italic', 'italic')}
      {block(Icons.UnorderList, 'Day.notes.list', 'item')}
      {block(Icons.CheckBox, 'Day.notes.check', 'check')}
      <button
        type="button"
        className={classNames(dayCss.Button, dayCss.ButtonPlain, dayCss.ButtonSmall, css.ToolsEnd)}
        disabled={!line}
        onClick={() => open({ kind: 'new_task', text: line })}
      >
        {t('Tasks.create')}
      </button>
    </div>
  );
}

function SaveState({ note }: { note: NoteSnapshot }) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const failed = ['failed', 'too_long', 'full'].includes(note.status);
  const texts: Record<NoteSnapshot['status'], string> = {
    new: t('Day.notes.only_you'),
    saved: note.savedAt
      ? t('Day.notes.saved_at', { time: formatTime(note.savedAt, i18n.language, hour24Clock) })
      : t('Day.notes.only_you'),
    waiting: t('Day.notes.saving'),
    saving: t('Day.notes.saving'),
    failed: t('Day.notes.failed'),
    too_long: t('Day.notes.too_long'),
    full: t('Day.notes.full'),
  };
  return (
    <p className={classNames(css.State, failed && css.StateFailed)} data-note-state={note.status}>
      <Icon size="100" src={failed ? Icons.Warning : Icons.Lock} />
      <span role={failed ? 'alert' : undefined}>{texts[note.status]}</span>
    </p>
  );
}

type NoteEditorProps = {
  session: NoteSession;
  onBack?: () => void;
  onDelete: () => void;
};

/** A page: its title and its lines. What is written saves itself. */
export function NoteEditor({ session, onBack, onDelete }: NoteEditorProps) {
  const { t } = useTranslation();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const note = useNoteSnapshot(session);
  const revision = note?.revision ?? 0;
  const first = session.get().doc;
  const [title, setTitle] = useState(first.title);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const editor = useMemo(
    () => withNotes(withHistory(withReact(createEditor()))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one editor per page.
    [session]
  );
  const [start] = useState(() => toEditor(first.blocks));
  const text = useRef<Descendant[]>(start);

  // Another device's text takes the place of this one.
  const shown = useRef(revision);
  useEffect(() => {
    if (shown.current === revision) return;
    shown.current = revision;
    const { doc } = session.get();
    setTitle(doc.title);
    const value = toEditor(doc.blocks);
    text.current = value;
    editor.selection = null;
    editor.children = value;
    editor.history = { undos: [], redos: [] };
    editor.onChange();
  }, [session, revision, editor]);

  // The title's lines are all in view.
  useEffect(() => {
    const field = titleField.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [title]);

  // A new page starts with the cursor in its title.
  useEffect(() => {
    if (!session.get().ref && !session.get().doc.title) titleField.current?.focus();
  }, [session]);

  const write = (nextTitle: string, value: Descendant[]) =>
    session.write({ title: nextTitle, blocks: fromEditor(value) });
  const renderElement = useCallback((props: RenderElementProps) => <Block {...props} />, []);
  const renderLeaf = useCallback((props: RenderLeafProps) => <Leaf {...props} />, []);
  const onKeyDown = (evt: KeyboardEvent<HTMLDivElement>) => {
    if (!(evt.ctrlKey || evt.metaKey) || evt.altKey || evt.shiftKey) return;
    const key = evt.key.toLowerCase();
    if (key === 'b' || key === 'i') {
      evt.preventDefault();
      toggleMark(editor, key === 'b' ? 'bold' : 'italic');
    }
  };
  if (!note) return null;

  return (
    <div className={css.Editor} data-note-editor>
      <header className={css.Bar}>
        {onBack && (
          <button
            type="button"
            className={dayCss.IconButton}
            aria-label={t('Tasks.back')}
            onClick={onBack}
          >
            <Icon size={phone ? '300' : '200'} src={Icons.ArrowLeft} />
          </button>
        )}
        <SaveState note={note} />
        {note.ref && (
          <button
            type="button"
            className={dayCss.IconButton}
            aria-label={t('Day.notes.delete')}
            title={t('Day.notes.delete')}
            onClick={onDelete}
          >
            <Icon size="200" src={Icons.Delete} />
          </button>
        )}
      </header>
      <Slate
        editor={editor}
        initialValue={start}
        onChange={(value) => {
          if (value === text.current) return;
          text.current = value;
          write(title, value);
        }}
      >
        <div className={css.Paper}>
          <div className={css.Width}>
            {note.copied && (
              <p role="status" className={dayCss.Hint}>
                {t('Day.notes.copied')}
              </p>
            )}
            <textarea
              ref={titleField}
              className={css.Title}
              rows={1}
              value={title}
              maxLength={MAX_NOTE_TITLE}
              placeholder={t('Day.notes.title')}
              aria-label={t('Day.notes.title')}
              dir="auto"
              onChange={(evt) => {
                const next = evt.currentTarget.value.replace(/\s*\n\s*/g, ' ');
                setTitle(next);
                write(next, text.current);
              }}
              onKeyDown={(evt) => {
                if (evt.key !== 'Enter' || evt.nativeEvent.isComposing) return;
                evt.preventDefault();
                ReactEditor.focus(editor);
                Transforms.select(editor, Editor.start(editor, []));
              }}
            />
            <Editable
              className={css.Text}
              renderElement={renderElement}
              renderLeaf={renderLeaf}
              onKeyDown={onKeyDown}
              onBlur={() => session.save()}
              placeholder={t('Day.notes.placeholder')}
              aria-label={t('Day.notes.text')}
              role="textbox"
              aria-multiline
            />
          </div>
        </div>
        <Tools />
      </Slate>
    </div>
  );
}

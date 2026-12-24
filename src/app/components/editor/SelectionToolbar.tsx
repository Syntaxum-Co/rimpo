import { Icon, IconSrc } from 'folds';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Editor, Range } from 'slate';
import { useSlate } from 'slate-react';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { isMarkdownActive, MarkdownSymbol, toggleMarkdown } from './markdownFormat';
import { isBlockActive } from './utils';
import { BlockType } from './types';
import * as css from './Editor.css';

const FORMATS: [symbol: MarkdownSymbol, icon: IconSrc, label: string][] = [
  ['**', Icons.Bold, 'Room.format.bold'],
  ['*', Icons.Italic, 'Room.format.italic'],
  ['~~', Icons.Strike, 'Room.format.strike'],
  ['`', Icons.Code, 'Room.format.code'],
  ['||', Icons.EyeBlind, 'Room.format.spoiler'],
];

/**
 * Phones: ways to format the selected text. They write its Markdown, which the editor styles.
 * Formats that aren't in the text (`toggleMark`) make Android keyboards write the next word
 * somewhere else.
 */
export function SelectionToolbar() {
  const { t } = useTranslation();
  const editor = useSlate();
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  const { selection } = editor;

  if (!isMarkdown || !selection || Range.isCollapsed(selection)) return null;
  if (!isBlockActive(editor, BlockType.Paragraph)) return null;
  if (Editor.string(editor, selection).trim() === '') return null;

  return (
    <div role="toolbar" aria-label={t('Room.composer.format')} className={css.SelectionToolbar}>
      {FORMATS.map(([symbol, icon, label]) => (
        <button
          key={symbol}
          type="button"
          aria-label={t(label)}
          aria-pressed={isMarkdownActive(editor, symbol)}
          className={css.SelectionToolbarButton}
          // The field keeps focus and the selection, so the keyboard stays open.
          onMouseDown={(evt) => evt.preventDefault()}
          onClick={() => toggleMarkdown(editor, symbol)}
        >
          <Icon size="200" src={icon} />
        </button>
      ))}
    </div>
  );
}

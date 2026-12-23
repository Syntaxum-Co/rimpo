import React, { useId, useState } from 'react';
import { Icon, Input } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useEditor } from '../../../components/editor';
import { useAlive } from '../../../hooks/useAlive';
import { haptic } from '../../../plugins/android/ui';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { randomStr } from '../../../utils/common';
import type { PanelFrame } from '../composer/ComposerDialog';
import { FormattedField } from '../composer/FormattedField';
import { readEditorText, WrittenText } from '../composer/editorText';
import * as pickerCss from '../forward/ForwardPicker.css';
import * as css from '../composer/ComposerPanel.css';
import {
  describeTemplate,
  MAX_NAME_LENGTH,
  searchTemplates,
  Template,
  TemplateChange,
  TemplateError,
} from './templateList';
import { useTemplates } from './useTemplates';

const ERROR_KEYS: Record<TemplateError['reason'], string> = {
  full: 'Room.templates.error_full',
  too_long: 'Room.templates.error_too_long',
  newer: 'Room.templates.error_newer',
};

/** With fewer the list fits the screen, and a search field would only be in the way. */
const SEARCH_FROM = 8;

type FormProps = {
  /** The template to change; without it a new one is made. */
  template?: Template;
  /** What a new one starts with. */
  initial?: WrittenText;
  apply: (change: TemplateChange) => Promise<void>;
  onDone: () => void;
};

function TemplateForm({ template, initial, apply, onDone }: FormProps) {
  const { t } = useTranslation();
  const alive = useAlive();
  const nameId = useId();
  const editor = useEditor();
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  const [name, setName] = useState(template?.name ?? '');
  const [empty, setEmpty] = useState(!template && !initial);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (change: TemplateChange) => {
    setBusy(true);
    setError(undefined);
    try {
      await apply(change);
      haptic('confirm');
      if (alive()) onDone();
    } catch (e) {
      if (!alive()) return;
      setError(t(e instanceof TemplateError ? ERROR_KEYS[e.reason] : 'Room.templates.failed'));
    } finally {
      if (alive()) setBusy(false);
    }
  };
  const save = () => {
    const text = readEditorText(editor, isMarkdown);
    if (!text || busy) return;
    run({
      put: {
        id: template?.id ?? randomStr(12),
        ...(name.trim() && { name: name.trim() }),
        ...text,
        updated_ts: Date.now(),
      },
    });
  };
  const failed = error && (
    <p className={pickerCss.Failed} role="alert">
      {error}
    </p>
  );

  if (deleting && template) {
    return (
      <div className={css.Panel}>
        <p className={css.Text}>
          <strong>{t('Room.templates.delete_title')}</strong>
          <br />
          {t('Room.templates.delete_text')}
        </p>
        {failed}
        <div className={css.Actions}>
          <button
            type="button"
            className={css.Quiet}
            disabled={busy}
            onClick={() => {
              setError(undefined);
              setDeleting(false);
            }}
          >
            {t('Room.templates.cancel')}
          </button>
          <button
            type="button"
            className={css.Critical}
            disabled={busy}
            onClick={() => run({ remove: template.id, ts: Date.now() })}
          >
            {t('Room.templates.delete')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={css.Panel}>
      <div className={css.Field}>
        <span className={css.Label}>{t('Room.templates.text')}</span>
        <FormattedField
          editor={editor}
          initial={template ?? initial}
          placeholder={t('Room.templates.text_placeholder')}
          onChange={() => setEmpty(!readEditorText(editor, isMarkdown))}
          onSubmit={save}
        />
      </div>
      <div className={css.Field}>
        <label className={css.Label} htmlFor={nameId}>
          {t('Room.templates.name')}
        </label>
        <input
          id={nameId}
          className={css.Input}
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          onChange={(evt) => setName(evt.currentTarget.value)}
          onKeyDown={(evt) => {
            if (evt.key === 'Enter' && !evt.nativeEvent.isComposing) save();
          }}
        />
      </div>
      {failed}
      <div className={css.Actions}>
        {template && (
          <button
            type="button"
            className={`${css.QuietCritical} ${css.ActionsStart}`}
            disabled={busy}
            onClick={() => {
              setError(undefined);
              setDeleting(true);
            }}
          >
            {t('Room.templates.delete')}
          </button>
        )}
        <button type="button" className={css.Primary} disabled={busy || empty} onClick={save}>
          {busy ? t('Room.templates.saving') : t('Room.templates.save')}
        </button>
      </div>
    </div>
  );
}

type TemplatesPanelProps = {
  Frame: PanelFrame;
  open: boolean;
  onClose: () => void;
  /** What is in the message field, to start a new template from. */
  written: () => WrittenText | undefined;
  onInsert: (text: WrittenText) => void;
};

/** The person's templates: a tap puts one into the message field, and sends nothing. */
export function TemplatesPanel({ Frame, open, onClose, written, onInsert }: TemplatesPanelProps) {
  const { t } = useTranslation();
  const { items, newer, apply } = useTemplates();
  const [current] = useState(written);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<{ template?: Template }>();
  const found = searchTemplates(items, query);
  const create = () => setForm({});

  let title = t('Room.templates.title');
  if (form) title = t(form.template ? 'Room.templates.edit' : 'Room.templates.new');

  const renderList = () => {
    if (newer) return <p className={css.Text}>{t('Room.templates.error_newer')}</p>;
    if (items.length === 0) {
      return (
        <div className={css.Empty}>
          <Icon className={css.EmptyIcon} size="500" src={Icons.Templates} />
          <h3 className={css.EmptyTitle}>{t('Room.templates.empty_title')}</h3>
          <p className={css.Text}>{t('Room.templates.empty_text')}</p>
          <button type="button" className={css.Primary} onClick={create}>
            {t(current ? 'Room.templates.new_from_text' : 'Room.templates.new')}
          </button>
          <p className={css.Note}>{t('Room.templates.privacy')}</p>
        </div>
      );
    }
    return (
      <>
        {items.length >= SEARCH_FROM && (
          <Input
            className={pickerCss.Search}
            variant="Background"
            size="400"
            radii="400"
            outlined
            type="search"
            aria-label={t('Room.templates.search')}
            placeholder={t('Room.templates.search')}
            before={<Icon size="100" src={Icons.Search} />}
            value={query}
            onChange={(evt: React.ChangeEvent<HTMLInputElement>) =>
              setQuery(evt.currentTarget.value)
            }
          />
        )}
        <div className={css.List}>
          {found.length === 0 && <p className={pickerCss.Empty}>{t('Room.templates.no_match')}</p>}
          {found.map((template) => {
            const { title: name, preview } = describeTemplate(template);
            return (
              <div key={template.id} className={css.Item}>
                <button type="button" className={css.Row} onClick={() => onInsert(template)}>
                  <span className={css.RowContent}>
                    <span className={css.RowTitle}>{name}</span>
                    {preview && <span className={css.RowNote}>{preview}</span>}
                  </span>
                </button>
                <button
                  type="button"
                  className={css.RowButton}
                  aria-label={t('Room.templates.edit_named', { name })}
                  onClick={() => setForm({ template })}
                >
                  <Icon size="100" src={Icons.Pencil} />
                </button>
              </div>
            );
          })}
        </div>
        <div className={css.Separator} />
        <div className={css.Bleed}>
          <button type="button" className={css.Row} onClick={create}>
            <Icon size="200" src={Icons.Plus} />
            <span className={css.RowTitle}>
              {t(current ? 'Room.templates.new_from_text' : 'Room.templates.new')}
            </span>
          </button>
        </div>
        <p className={css.Note}>{t('Room.templates.privacy')}</p>
      </>
    );
  };

  return (
    <Frame open={open} onClose={onClose} title={title}>
      {form ? (
        <TemplateForm
          template={form.template}
          initial={current}
          apply={apply}
          onDone={() => setForm(undefined)}
        />
      ) : (
        <div className={css.Panel}>{renderList()}</div>
      )}
    </Frame>
  );
}

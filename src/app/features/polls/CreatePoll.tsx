import React, { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { Button, Input, Switch, Text, TextArea } from 'folds';
import { useTranslation } from 'react-i18next';
import {
  MultilineField,
  SwitchRow,
  TopAppBar,
  useBackLayer,
} from '../../pages/client/phone/chrome';
import * as phoneForm from '../../pages/client/phone/chrome/forms.css';
import { RiseIn } from '../../styles/Motion.css';
import { MAX_OPTION, MAX_QUESTION, PollDraft } from './pollContent';
import {
  checkForm,
  EMPTY_FORM,
  hasErrors,
  PollForm,
  tidyOptions,
  toDraft,
  writeOption,
} from './pollForm';
import { PollDialog } from './PollDialog';
import * as css from './Poll.css';

type CreatePollProps = {
  open: boolean;
  phone?: boolean;
  onClose: () => void;
  onSend: (draft: PollDraft) => void;
};

/** Phone: a page over the conversation. Back and Escape close it. */
function PollPage({
  title,
  actions,
  onClose,
  children,
}: {
  title: string;
  actions: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useBackLayer(true, onClose);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const handleKeyDown = (evt: globalThis.KeyboardEvent) => {
      if (evt.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);
  // The attach sheet gives the focus back to its button when it has slid out.
  useEffect(() => {
    const timer = window.setTimeout(() => ref.current?.querySelector('textarea')?.focus(), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return createPortal(
    <div
      ref={ref}
      className={classNames(css.page, RiseIn)}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
    >
      <TopAppBar title={title} onBack={onClose} actions={actions} />
      <div className={phoneForm.body}>{children}</div>
    </div>,
    document.body
  );
}

/**
 * Writes a poll. What was typed stays while the conversation is open, so closing by accident
 * loses nothing.
 */
export function CreatePoll({ open, phone, onClose, onSend }: CreatePollProps) {
  const { t } = useTranslation();
  const id = useId();
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const [form, setForm] = useState<PollForm>(EMPTY_FORM);
  // What is missing is only said once someone tries to send; what is wrong, at once.
  const [tried, setTried] = useState(false);
  if (!open) return null;

  const change = (part: Partial<PollForm>) => setForm((current) => ({ ...current, ...part }));
  const errors = checkForm(form);
  const questionProblem = {
    empty: tried ? t('Polls.error_question') : undefined,
    long: t('Polls.error_long', { max: MAX_QUESTION }),
  };
  const questionError = errors.question && questionProblem[errors.question];
  const optionError = (index: number): string | undefined => {
    const problem = errors.options.get(index);
    if (problem === 'long') return t('Polls.error_long', { max: MAX_OPTION });
    if (problem === 'repeated') return t('Polls.error_repeated');
    return problem === 'missing' && tried ? t('Polls.error_options') : undefined;
  };

  const send = () => {
    if (hasErrors(errors)) {
      setTried(true);
      // After the errors are drawn, so the field is announced with its problem.
      window.setTimeout(() => {
        const fields = fieldsRef.current?.closest('[role=dialog]');
        fields?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
      }, 0);
      return;
    }
    onSend(toDraft(form));
    setForm(EMPTY_FORM);
    setTried(false);
    onClose();
  };

  /** Enter goes on to the next option. */
  const handleKeyDown = (evt: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (evt.key !== 'Enter' || evt.nativeEvent.isComposing) return;
    evt.preventDefault();
    fieldsRef.current?.querySelectorAll('input')[index + 1]?.focus();
  };

  const options = (
    <fieldset
      ref={fieldsRef}
      className={classNames(css.field, phone && css.pageOptions)}
      onBlur={(evt) => {
        // Leaving the options, not going from one to the next: the row under a tap stays there.
        if (evt.currentTarget.contains(evt.relatedTarget)) return;
        change({ options: tidyOptions(form.options) });
      }}
    >
      <legend className={css.label} style={{ marginBottom: 6 }}>
        {t('Polls.options')}
      </legend>
      <div className={css.optionFields}>
        {form.options.map((option, index) => {
          const error = optionError(index);
          const name = t('Polls.option', { number: index + 1 });
          const field = {
            value: option,
            placeholder: name,
            'aria-label': name,
            'aria-invalid': !!error,
            'aria-describedby': error ? `${id}-${index}` : undefined,
            onChange: (evt: React.ChangeEvent<HTMLInputElement>) =>
              change({ options: writeOption(form.options, index, evt.currentTarget.value) }),
            onKeyDown: (evt: KeyboardEvent<HTMLInputElement>) => handleKeyDown(evt, index),
          };
          return (
            // eslint-disable-next-line react/no-array-index-key -- an option is its position.
            <div key={index} className={css.field}>
              {phone ? (
                <input type="text" enterKeyHint="next" className={phoneForm.input} {...field} />
              ) : (
                <Input
                  size="400"
                  radii="300"
                  variant="Background"
                  outlined
                  className={error ? css.fieldWrong : undefined}
                  {...field}
                />
              )}
              {error && (
                <span id={`${id}-${index}`} className={css.error}>
                  {error}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );

  if (phone) {
    return (
      <PollPage
        title={t('Polls.new')}
        onClose={onClose}
        actions={
          <button type="button" className={phoneForm.saveAction} onClick={send}>
            {t('Polls.send_short')}
          </button>
        }
      >
        <MultilineField
          label={t('Polls.question')}
          placeholder={t('Polls.question_hint')}
          minRows={1}
          value={form.question}
          error={questionError}
          onChange={(question) => change({ question })}
        />
        {options}
        <SwitchRow
          title={t('Polls.multiple')}
          checked={form.multiple}
          onChange={(multiple) => change({ multiple })}
        />
        <SwitchRow
          title={t('Polls.hide')}
          checked={form.hidden}
          onChange={(hidden) => change({ hidden })}
        />
      </PollPage>
    );
  }

  return (
    <PollDialog
      title={t('Polls.new')}
      onClose={onClose}
      actions={
        <>
          <Button variant="Primary" fill="None" radii="300" onClick={onClose}>
            <Text size="B400">{t('Polls.cancel')}</Text>
          </Button>
          <Button variant="Primary" radii="300" onClick={send}>
            <Text size="B400">{t('Polls.send')}</Text>
          </Button>
        </>
      }
    >
      <div className={css.form}>
        <div className={css.field}>
          <label htmlFor={`${id}-question`} className={css.label}>
            {t('Polls.question')}
          </label>
          <TextArea
            id={`${id}-question`}
            rows={2}
            resize="None"
            radii="300"
            variant="Background"
            outlined
            className={questionError ? css.fieldWrong : undefined}
            placeholder={t('Polls.question_hint')}
            value={form.question}
            aria-invalid={!!questionError}
            aria-describedby={questionError ? `${id}-question-error` : undefined}
            onChange={(evt) => change({ question: evt.currentTarget.value })}
          />
          {questionError && (
            <span id={`${id}-question-error`} className={css.error}>
              {questionError}
            </span>
          )}
        </div>
        {options}
        <div className={css.setting}>
          <Text id={`${id}-multiple`} className={css.settingText} size="T300">
            {t('Polls.multiple')}
          </Text>
          <Switch
            variant="Primary"
            value={form.multiple}
            aria-labelledby={`${id}-multiple`}
            onChange={(multiple) => change({ multiple })}
          />
        </div>
        <div className={css.setting}>
          <Text id={`${id}-hide`} className={css.settingText} size="T300">
            {t('Polls.hide')}
          </Text>
          <Switch
            variant="Primary"
            value={form.hidden}
            aria-labelledby={`${id}-hide`}
            onChange={(hidden) => change({ hidden })}
          />
        </div>
      </div>
    </PollDialog>
  );
}

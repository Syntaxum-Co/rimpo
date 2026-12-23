import React, { FormEvent, useLayoutEffect, useState } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { SwitchRow } from '../../pages/client/phone/chrome';
import * as readingCss from '../agents/reading/Reading.css';
import { CalendarLayer } from '../calendar/CalendarLayer';
import { useCalendarsOffered } from '../calendar/useCalendars';
import * as pickerCss from '../room/forward/ForwardPicker.css';
import { ChoiceRow, Mark, RowIcon } from '../tasks/TaskForm';
import * as taskCss from '../tasks/TaskForm.css';
import { MAX_STATUS, OwnStatus, setStatus, splitStatus } from './statusContent';
import { useOwnStatus } from './useOwnStatus';
import * as css from './Status.css';

const EMOJIS =
  '💬 🎯 💻 📝 📚 🎧 🏡 🏢 🚌 🚗 ✈️ 🌴 🍽️ ☕ 🤒 🩺 👶 🐶 🏃 🎉 🎂 😴 🤔 🙏 🔥 🚀 🔧 🧪 📦 ⏳ 🚫 👋'.split(
    ' '
  );

type Lasts = 'always' | 'half_hour' | 'hour' | 'hours' | 'today';
const LASTS: { lasts: Lasts; label: string }[] = [
  { lasts: 'always', label: 'Status.until.always' },
  { lasts: 'half_hour', label: 'Status.until.half_hour' },
  { lasts: 'hour', label: 'Status.until.hour' },
  { lasts: 'hours', label: 'Status.until.hours' },
  { lasts: 'today', label: 'Status.until.today' },
];
const SUGGESTIONS: { emoji: string; label: string; lasts: Lasts }[] = [
  { emoji: '🎯', label: 'Status.suggest.focus', lasts: 'hour' },
  { emoji: '🍽️', label: 'Status.suggest.lunch', lasts: 'hour' },
  { emoji: '🏡', label: 'Status.suggest.home', lasts: 'today' },
  { emoji: '🤒', label: 'Status.suggest.sick', lasts: 'today' },
  { emoji: '🌴', label: 'Status.suggest.vacation', lasts: 'always' },
];

const endOf = (lasts: Lasts, now: number): number | undefined => {
  const minutes = { half_hour: 30, hour: 60, hours: 240 };
  if (lasts === 'always') return undefined;
  if (lasts === 'today') return new Date(now).setHours(24, 0, 0, 0);
  return now + minutes[lasts] * 60_000;
};

type StatusEditorProps = { open: boolean; onClose: () => void };

/** Says what the person is doing, for how long, and what rimpo may say by itself. */
export function StatusEditor({ open, onClose }: StatusEditorProps) {
  const { t } = useTranslation();
  const alive = useAlive();
  const calendars = useCalendarsOffered();
  const [own, save] = useOwnStatus();
  const [step, setStep] = useState<'status' | 'emoji' | 'until'>('status');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [words, setWords] = useState('');
  // Undefined keeps the end the status already has.
  const [lasts, setLasts] = useState<Lasts>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = setStatus(own, Date.now());

  // Before the first paint: later, it would take away what was typed meanwhile.
  useLayoutEffect(() => {
    if (!open) return;
    const parts = splitStatus(current ?? '');
    setStep('status');
    setEmoji(parts.emoji);
    setWords(parts.words);
    setLasts(current && own.until ? undefined : 'always');
    setFailed(false);
    setBusy(false);
    // What is typed stays when another device changes the status meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const store = async (next: OwnStatus, done?: () => void) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await save(next);
      if (alive()) done?.();
    } catch {
      if (alive()) setFailed(true);
    }
    if (alive()) setBusy(false);
  };
  const submit = (evt: FormEvent) => {
    evt.preventDefault();
    if (!words.trim()) return;
    // An emoji typed in the words is the emoji.
    const typed = splitStatus(words.trim());
    const text = typed.words !== words.trim() ? words.trim() : `${emoji} ${words.trim()}`;
    const until = lasts ? endOf(lasts, Date.now()) : own.until;
    store({ ...own, text, until }, onClose);
  };

  const lastsLabel = LASTS.find((each) => each.lasts === lasts)?.label;
  const endLabel = lastsLabel
    ? t(lastsLabel)
    : new Date(own.until ?? 0).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

  let title = t('Status.title');
  let body = (
    <form onSubmit={submit}>
      <div className={taskCss.Form}>
        <div className={css.Field}>
          <button
            type="button"
            className={css.Pick}
            aria-label={t('Status.emoji')}
            onClick={() => setStep('emoji')}
          >
            {emoji}
          </button>
          <input
            className={taskCss.Title}
            value={words}
            onChange={(evt) => setWords(evt.currentTarget.value)}
            aria-label={t('Status.words')}
            placeholder={t('Status.words')}
            maxLength={MAX_STATUS - 12}
            autoComplete="off"
            dir="auto"
          />
        </div>
        <p className={css.Note}>{t('Status.who_sees')}</p>
      </div>
      {words.trim() ? (
        <ChoiceRow
          leading={<RowIcon src={Icons.RecentClock} />}
          label={t('Status.clear_after')}
          value={endLabel}
          onClick={() => setStep('until')}
        />
      ) : (
        SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion.label}
            type="button"
            className={taskCss.Row}
            onClick={() => {
              setEmoji(suggestion.emoji);
              setWords(t(suggestion.label));
              setLasts(suggestion.lasts);
            }}
          >
            <span className={classNames(taskCss.RowIcon, css.RowEmoji)} aria-hidden>
              {suggestion.emoji}
            </span>
            <span className={taskCss.RowText}>
              <span className={taskCss.RowName}>{t(suggestion.label)}</span>
              <span className={taskCss.RowNote}>
                {t(LASTS.find((each) => each.lasts === suggestion.lasts)?.label ?? '')}
              </span>
            </span>
          </button>
        ))
      )}
      <SwitchRow
        title={t('Status.auto_call')}
        checked={own.call}
        onChange={(call) => store({ ...own, call })}
      />
      {calendars && (
        <SwitchRow
          title={t('Status.auto_event')}
          subtitle={t('Status.auto_event_about')}
          checked={own.event}
          onChange={(event) => store({ ...own, event })}
        />
      )}
      <div className={readingCss.Footer}>
        {failed && (
          <p className={pickerCss.Failed} role="alert">
            {t('Status.failed')}
          </p>
        )}
        <button type="submit" className={pickerCss.Send} disabled={busy || !words.trim()}>
          {t('Status.save')}
        </button>
        {current && (
          <button
            type="button"
            className={readingCss.Quiet}
            onClick={() => store({ call: own.call, event: own.event }, onClose)}
          >
            {t('Status.clear')}
          </button>
        )}
      </div>
    </form>
  );
  if (step === 'emoji') {
    title = t('Status.emoji');
    body = (
      <div className={taskCss.Form}>
        <div className={css.Emojis}>
          {EMOJIS.map((each) => (
            <button
              key={each}
              type="button"
              className={css.Pick}
              aria-pressed={each === emoji}
              onClick={() => {
                setEmoji(each);
                setStep('status');
              }}
            >
              {each}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (step === 'until') {
    title = t('Status.clear_after');
    body = (
      <div role="radiogroup" aria-label={title}>
        {LASTS.map((each) => (
          <button
            key={each.lasts}
            type="button"
            role="radio"
            aria-checked={each.lasts === lasts}
            className={taskCss.Row}
            onClick={() => {
              setLasts(each.lasts);
              setStep('status');
            }}
          >
            <span className={classNames(taskCss.RowText, taskCss.RowName)}>{t(each.label)}</span>
            <Mark on={each.lasts === lasts} />
          </button>
        ))}
      </div>
    );
  }

  return (
    <CalendarLayer
      open={open}
      title={title}
      onBack={step === 'status' ? undefined : () => setStep('status')}
      onClose={onClose}
    >
      {body}
    </CalendarLayer>
  );
}

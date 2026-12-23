import React, { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import * as pickerCss from '../../room/forward/ForwardPicker.css';
import { ChoiceRow, PersonFace, RowIcon } from '../../tasks/TaskForm';
import * as taskCss from '../../tasks/TaskForm.css';
import { calendarDay, formatDay } from '../../tasks/taskDates';
import { PROVIDER_NAMES } from '../providers';
import type { ReadingError } from './readingApi';
import type { ReadingTarget } from './readingAtoms';
import type { Reading } from './useReading';
import * as css from './Reading.css';

const ERRORS: Record<ReadingError, string> = {
  denied: 'Reading.error.denied',
  limit: 'Reading.error.limit',
  too_long: 'Reading.error.too_long',
  empty: 'Reading.error.empty',
  failed: 'Reading.error.failed',
};

type FactRowProps = { leading: ReactNode; label: string; value: string };
export function FactRow({ leading, label, value }: FactRowProps) {
  return (
    <div className={css.Fact}>
      {leading}
      <span className={taskCss.RowText}>
        <span className={taskCss.RowNote}>{label}</span>
        <span className={taskCss.RowName}>{value}</span>
      </span>
    </div>
  );
}

/** From when to when, saying each day only once. */
const formatRange = (from: number, to: number, language: string, hour24Clock: boolean): string =>
  (
    new Intl.DateTimeFormat(language, {
      day: 'numeric',
      month: 'short',
      hour: hour24Clock ? '2-digit' : 'numeric',
      minute: '2-digit',
      hourCycle: hour24Clock ? 'h23' : 'h12',
    }) as Intl.DateTimeFormat & { formatRange: (start: number, end: number) => string }
  ).formatRange(from, Math.max(from, to));

type ConfirmStepProps = {
  target: ReadingTarget;
  reading: Reading;
  onAgent: () => void;
  onDay: () => void;
};

/** What would be sent, to whom. The button is the only way anything leaves. */
export function ConfirmStep({ target, reading, onAgent, onDay }: ConfirmStepProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { agent, day, preview, error, answer } = reading;
  const sending = answer?.kind === 'sending';
  const provider = preview?.provider ?? agent.provider ?? 'openrouter';
  const providerName = PROVIDER_NAMES[provider];
  const face = (
    <PersonFace room={target.room} person={{ userId: agent.matrixUserId, name: agent.name }} />
  );
  const nothing = preview?.kind === 'missed' && preview.messages === 0;

  const waiting = error ? '—' : t('Reading.counting');
  let what: ReactNode;
  if (target.kind === 'transcript') {
    what = (
      <FactRow
        leading={<RowIcon src={Icons.PlainText} />}
        label={
          preview?.kind === 'transcript' ? t('Reading.lines', { count: preview.lines }) : waiting
        }
        value={target.transcript.name}
      />
    );
  } else {
    what = (
      <FactRow
        leading={<RowIcon src={Icons.Message} />}
        label={
          preview?.kind === 'missed' && preview.first_ts !== null && preview.last_ts !== null
            ? formatRange(preview.first_ts, preview.last_ts, i18n.language, hour24Clock)
            : t('Reading.what')
        }
        value={
          preview?.kind === 'missed' ? t('Reading.messages', { count: preview.messages }) : waiting
        }
      />
    );
  }
  const limits =
    preview?.kind === 'missed' && !nothing
      ? [
          preview.limited && t('Reading.limited'),
          preview.cut > 0 && t('Reading.cut', { count: preview.cut }),
          preview.left_out > 0 &&
            t('Reading.left_out', { count: preview.left_out, name: agent.name }),
        ].filter((line): line is string => !!line)
      : [];

  return (
    <>
      <div className={css.Rows}>
        {what}
        {limits.length > 0 && <p className={css.FactNote}>{limits.join(' ')}</p>}
        {day && (
          <ChoiceRow
            leading={<RowIcon src={Icons.Calendar} />}
            label={t('Reading.meeting_day')}
            value={formatDay(day, i18n.language, calendarDay(Date.now()), 'long')}
            onClick={onDay}
          />
        )}
        {target.agents.length > 1 ? (
          <ChoiceRow
            leading={face}
            label={t('Phone.agents.agent')}
            value={agent.name}
            onClick={onAgent}
          />
        ) : (
          <FactRow leading={face} label={t('Phone.agents.agent')} value={agent.name} />
        )}
        <FactRow
          leading={<RowIcon src={Icons.Server} />}
          label={t('Reading.goes_to')}
          value={provider === 'openrouter' ? t('Reading.openrouter') : providerName}
        />
      </div>
      {!nothing && (
        <p className={css.Words}>
          {target.kind === 'missed' ? t('Reading.note_missed') : t('Reading.note_transcript')}
        </p>
      )}
      <div className={css.Footer}>
        {error && (
          <p className={pickerCss.Failed} role="alert">
            {t(ERRORS[error], { name: agent.name })}
          </p>
        )}
        {nothing && (
          <p className={css.FooterNote} role="status">
            {t('Reading.up_to_date')}
          </p>
        )}
        {error === 'failed' && !preview && (
          <button type="button" className={pickerCss.Send} onClick={reading.retry}>
            {t('Tasks.retry')}
          </button>
        )}
        {!nothing && !(error && !preview) && (
          <button
            type="button"
            className={pickerCss.Send}
            disabled={!preview?.id || sending}
            onClick={reading.send}
          >
            {sending ? t('Reading.reading') : t('Phone.agent.send', { provider: providerName })}
          </button>
        )}
      </div>
    </>
  );
}

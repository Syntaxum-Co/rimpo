import React, { FormEvent, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { PROVIDER_NAMES } from '../agents/providers';
import { FactRow } from '../agents/reading/ConfirmStep';
import * as readingCss from '../agents/reading/Reading.css';
import * as pickerCss from '../room/forward/ForwardPicker.css';
import { ChoiceRow, Mark, PersonFace, RowIcon } from '../tasks/TaskForm';
import * as taskCss from '../tasks/TaskForm.css';
import {
  AgendaDays,
  CalendarEvent,
  QuestionAnswer,
  QuestionError,
  questionError,
  QuestionPreview,
} from './calendarApi';
import { CalendarLayer } from './CalendarLayer';
import { eventTitle, eventWhen } from './eventWords';
import { AgendaAgent, useCalendarApi } from './useCalendars';
import * as css from './Agenda.css';

const MAX_QUESTION = 1000;

const ERRORS: Record<QuestionError, string> = {
  denied: 'Calendar.error.denied',
  limit: 'Calendar.error.limit',
  changed: 'Calendar.error.changed',
  sign_in: 'Calendar.error.sign_in',
  failed: 'Calendar.error.failed',
};

function EventLines({ events }: { events: CalendarEvent[] }) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const now = Date.now();
  return (
    <>
      {events.map((event) => {
        const title = eventTitle(t, event);
        const when = eventWhen(t, i18n.language, hour24Clock, event, now);
        return (
          <li key={`${event.service} ${when} ${title}`} className={css.SentEvent}>
            <span className={css.SentTitle}>
              <bdi>{title}</bdi>
              {event.place && <bdi>{` (${event.place})`}</bdi>}
            </span>
            {when}
          </li>
        );
      })}
    </>
  );
}

type AskBodyProps = {
  agents: AgendaAgent[];
  agent: AgendaAgent;
  days: AgendaDays;
  choosing: boolean;
  onChoose: (agent?: AgendaAgent) => void;
  preview?: QuestionPreview;
  onPreview: (preview?: QuestionPreview) => void;
};
function AskBody({ agents, agent, days, choosing, onChoose, preview, onPreview }: AskBodyProps) {
  const { t, i18n } = useTranslation();
  const api = useCalendarApi();
  const alive = useAlive();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<QuestionAnswer>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<QuestionError>();
  const { room } = agent;
  const face = <PersonFace room={room} person={{ userId: agent.matrixUserId, name: agent.name }} />;
  const asked = question.trim();

  /** Nothing goes to the provider here. */
  const check = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!api || busy || !asked) return;
    setBusy(true);
    setError(undefined);
    try {
      const next = await api.preview(room.roomId, agent.matrixUserId, asked, days);
      if (alive()) onPreview(next);
    } catch (failure) {
      if (alive()) setError(questionError(failure));
    }
    if (alive()) setBusy(false);
  };

  const send = async () => {
    if (!api || busy || !preview) return;
    setBusy(true);
    setError(undefined);
    try {
      const next = await api.send(room.roomId, preview.id, asked, days, i18n.language);
      if (alive()) {
        setAnswer(next);
        // Nothing to go back to: the confirmation is used up.
        onPreview(undefined);
      }
    } catch (failure) {
      if (!alive()) return;
      // The confirmation is used up: back to the question, which is still there.
      onPreview(undefined);
      setError(questionError(failure));
    }
    if (alive()) setBusy(false);
  };

  const failed = error && (
    <p className={pickerCss.Failed} role="alert">
      {t(ERRORS[error], { name: agent.name })}
    </p>
  );

  if (choosing) {
    return (
      <div role="radiogroup" aria-label={t('Phone.agents.agent')}>
        {agents.map((each) => (
          <button
            key={each.matrixUserId}
            type="button"
            role="radio"
            aria-checked={each === agent}
            className={taskCss.Row}
            onClick={() => onChoose(each)}
          >
            <PersonFace room={each.room} person={{ userId: each.matrixUserId, name: each.name }} />
            <span className={taskCss.RowText}>
              <span className={taskCss.RowName}>{each.name}</span>
            </span>
            <Mark on={each === agent} />
          </button>
        ))}
      </div>
    );
  }

  if (answer) {
    return (
      <>
        <p className={css.Quote} dir="auto">
          {asked}
        </p>
        <ul className={readingCss.Points} data-agenda-answer>
          {answer.points.map(({ text, events }) => (
            <li key={text} className={readingCss.Point}>
              <p className={readingCss.PointText} dir="auto">
                {text}
              </p>
              {events.length > 0 && (
                <ul className={css.About}>
                  <EventLines events={events} />
                </ul>
              )}
            </li>
          ))}
        </ul>
        <div className={readingCss.Footer}>
          <p className={readingCss.FooterNote}>
            {`${t('Reading.made_by', {
              provider: PROVIDER_NAMES[answer.provider],
              model: answer.model,
            })} ${t('Reading.only_you')}`}
          </p>
          <button
            type="button"
            className={readingCss.Quiet}
            onClick={() => {
              setAnswer(undefined);
              setQuestion('');
              onPreview(undefined);
            }}
          >
            {t('Calendar.ask_again')}
          </button>
        </div>
      </>
    );
  }

  if (preview) {
    const provider = PROVIDER_NAMES[preview.provider];
    return (
      <>
        <p className={css.Quote} dir="auto">
          {asked}
        </p>
        <div className={readingCss.Rows}>
          <FactRow
            leading={<RowIcon src={Icons.Calendar} />}
            label={t('Calendar.sent')}
            value={t('Calendar.events', { count: preview.events.length })}
          />
          {preview.more && <p className={readingCss.FactNote}>{t('Calendar.more')}</p>}
          {preview.events.length > 0 && (
            // A list that scrolls has to be reachable with the keyboard.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            <ul className={css.Sent} tabIndex={0} aria-label={t('Calendar.sent')}>
              <EventLines events={preview.events} />
            </ul>
          )}
          <FactRow
            leading={<RowIcon src={Icons.Server} />}
            label={t('Reading.goes_to')}
            value={preview.provider === 'openrouter' ? t('Reading.openrouter') : provider}
          />
        </div>
        <p className={readingCss.Words}>{t('Calendar.sent_note')}</p>
        <div className={readingCss.Footer}>
          <button type="button" className={pickerCss.Send} disabled={busy} onClick={send}>
            {busy ? t('Reading.reading') : t('Phone.agent.send', { provider })}
          </button>
        </div>
      </>
    );
  }

  return (
    <form onSubmit={check}>
      <div className={css.Question}>
        <textarea
          className={taskCss.Title}
          rows={3}
          value={question}
          maxLength={MAX_QUESTION}
          onChange={(evt) => setQuestion(evt.currentTarget.value)}
          aria-label={t('Calendar.question')}
          placeholder={t('Calendar.question_example')}
        />
      </div>
      {agents.length > 1 ? (
        <ChoiceRow
          leading={face}
          label={t('Phone.agents.agent')}
          value={agent.name}
          onClick={() => onChoose()}
        />
      ) : (
        <FactRow leading={face} label={t('Phone.agents.agent')} value={agent.name} />
      )}
      <div className={readingCss.Footer}>
        {failed}
        <button type="submit" className={pickerCss.Send} disabled={busy || !asked}>
          {busy ? t('Calendar.checking') : t('Calendar.continue')}
        </button>
      </div>
    </form>
  );
}

type AskAgendaProps = {
  open: boolean;
  agents: AgendaAgent[];
  days: AgendaDays;
  onClose: () => void;
};

/** A question to an agent about the days on screen. Only the person sees the answer. */
export function AskAgenda({ open, agents, days, onClose }: AskAgendaProps) {
  const { t } = useTranslation();
  const [opening, setOpening] = useState(0);
  const [agent, setAgent] = useState<AgendaAgent>();
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState<QuestionPreview>();
  // Before the first paint: later, it would take away what was typed meanwhile.
  useLayoutEffect(() => {
    if (!open) return;
    setOpening((count) => count + 1);
    setChoosing(false);
    setPreview(undefined);
  }, [open]);

  const selected = agent ?? agents[0];
  if (!selected) return null;
  const back = () => {
    if (choosing) setChoosing(false);
    else setPreview(undefined);
  };
  return (
    <CalendarLayer
      open={open}
      title={choosing ? t('Phone.agents.agent') : t('Calendar.ask')}
      onBack={choosing || preview ? back : undefined}
      onClose={onClose}
    >
      <AskBody
        key={opening}
        agents={agents}
        agent={selected}
        days={days}
        choosing={choosing}
        onChoose={(chosen) => {
          if (chosen) setAgent(chosen);
          setChoosing(!chosen);
        }}
        preview={preview}
        onPreview={setPreview}
      />
    </CalendarLayer>
  );
}

import React, { FormEvent, useEffect, useId, useLayoutEffect, useState } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { GatewayRequestError } from '../agents/agentManagerApi';
import * as readingCss from '../agents/reading/Reading.css';
import * as pickerCss from '../room/forward/ForwardPicker.css';
import { ChoiceRow, RowIcon } from '../tasks/TaskForm';
import * as taskCss from '../tasks/TaskForm.css';
import { CalendarService, ConnectedCalendar, SERVICE_NAMES } from './calendarApi';
import { CalendarLayer } from './CalendarLayer';
import { useCalendarApi } from './useCalendars';
import * as css from './Agenda.css';

type StepProps = { service: CalendarService; onDone: () => void };

/** Signing in happens in the browser. The code it ends with proves who is connecting. */
function ConnectStep({ service, onDone }: StepProps) {
  const { t, i18n } = useTranslation();
  const api = useCalendarApi();
  const alive = useAlive();
  const field = useId();
  const [url, setUrl] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const name = SERVICE_NAMES[service];

  useEffect(() => {
    let current = true;
    setUrl(undefined);
    api
      ?.signIn(service, i18n.language)
      .then((started) => current && setUrl(started.url))
      .catch(() => current && setError(t('Calendar.connect_failed')));
    return () => {
      current = false;
    };
  }, [api, service, i18n.language, attempt, t]);

  const startAgain = () => {
    setError(undefined);
    setOpened(false);
    setCode('');
    setAttempt((count) => count + 1);
  };

  const finish = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!api || busy || !code.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.finish(service, code);
      if (alive()) onDone();
    } catch (failure) {
      if (!alive()) return;
      const wrong = failure instanceof GatewayRequestError && failure.status === 422;
      setError(t(wrong ? 'Calendar.code_wrong' : 'Calendar.connect_failed'));
      setBusy(false);
    }
  };

  if (!opened) {
    return (
      <>
        <p className={readingCss.Words}>{t('Calendar.connect_about')}</p>
        <p className={readingCss.Words}>{t('Status.calendar_note')}</p>
        <div className={readingCss.Footer}>
          {error && (
            <p className={pickerCss.Failed} role="alert">
              {error}
            </p>
          )}
          {error ? (
            <button type="button" className={pickerCss.Send} onClick={startAgain}>
              {t('Tasks.retry')}
            </button>
          ) : (
            <a
              className={classNames(pickerCss.Send, css.LinkButton)}
              href={url}
              aria-disabled={!url || undefined}
              target="_blank"
              rel="noreferrer noopener"
              onClick={() => url && setOpened(true)}
            >
              {t('Calendar.continue_to', { name: service === 'google' ? 'Google' : 'Microsoft' })}
            </a>
          )}
        </div>
      </>
    );
  }
  return (
    <form onSubmit={finish}>
      <p className={readingCss.Words}>{t('Calendar.code_about')}</p>
      <div className={css.Question}>
        <input
          id={field}
          className={classNames(taskCss.Title, css.Code)}
          value={code}
          onChange={(evt) => {
            setCode(evt.currentTarget.value);
            setError(undefined);
          }}
          aria-label={t('Calendar.code')}
          placeholder={t('Calendar.code')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
        />
      </div>
      <div className={readingCss.Footer}>
        {error && (
          <p className={pickerCss.Failed} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={pickerCss.Send} disabled={busy || !code.trim()}>
          {busy ? t('Calendar.connecting') : t('Calendar.connect', { name })}
        </button>
        <button type="button" className={readingCss.Quiet} onClick={startAgain}>
          {t('Calendar.start_again')}
        </button>
      </div>
    </form>
  );
}

function DisconnectStep({ service, onDone }: StepProps) {
  const { t } = useTranslation();
  const api = useCalendarApi();
  const alive = useAlive();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const disconnect = async () => {
    if (!api || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await api.disconnect(service);
      if (alive()) onDone();
    } catch {
      if (!alive()) return;
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <>
      <p className={readingCss.Words}>
        {service === 'google'
          ? t('Calendar.disconnect_google')
          : t('Calendar.disconnect_microsoft')}
      </p>
      <div className={readingCss.Footer}>
        {failed && (
          <p className={pickerCss.Failed} role="alert">
            {t('Calendar.disconnect_failed')}
          </p>
        )}
        <button type="button" className={pickerCss.Send} disabled={busy} onClick={disconnect}>
          {busy ? t('Calendar.disconnecting') : t('Calendar.disconnect')}
        </button>
      </div>
    </>
  );
}

type ConnectCalendarsProps = {
  open: boolean;
  calendars: ConnectedCalendar[];
  onClose: () => void;
  onChanged: () => void;
};

/** Which calendars are connected, connecting one and disconnecting it. */
export function ConnectCalendars({ open, calendars, onClose, onChanged }: ConnectCalendarsProps) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<ConnectedCalendar>();
  // Before the first paint: later, it would undo a quick choice.
  useLayoutEffect(() => {
    if (open) setChosen(undefined);
  }, [open]);

  const status = (calendar: ConnectedCalendar) => {
    if (calendar.sign_in_again) return t('Calendar.expired');
    return calendar.connected ? t('Calendar.connected') : t('Calendar.not_connected');
  };
  const done = () => {
    setChosen(undefined);
    onChanged();
  };
  const connecting = chosen && (!chosen.connected || chosen.sign_in_again);
  let title = t('Calendar.manage');
  if (chosen) {
    title = t(connecting ? 'Calendar.connect' : 'Calendar.disconnect_name', {
      name: SERVICE_NAMES[chosen.service],
    });
  }

  let body = (
    <div className={readingCss.Rows}>
      {calendars.map((calendar) => (
        <ChoiceRow
          key={calendar.service}
          leading={<RowIcon src={Icons.Calendar} />}
          label={status(calendar)}
          value={SERVICE_NAMES[calendar.service]}
          onClick={() => setChosen(calendar)}
        />
      ))}
    </div>
  );
  if (chosen) {
    body = connecting ? (
      <ConnectStep service={chosen.service} onDone={done} />
    ) : (
      <DisconnectStep service={chosen.service} onDone={done} />
    );
  }

  return (
    <CalendarLayer
      open={open}
      title={title}
      onBack={chosen && (() => setChosen(undefined))}
      onClose={onClose}
    >
      {body}
    </CalendarLayer>
  );
}

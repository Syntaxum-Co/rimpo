import React, { FormEvent, useId, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Calendar } from '../../components/date-time-choice';
import { useAlive } from '../../hooks/useAlive';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import { calendarDay } from '../tasks/taskDates';
import { AccountListError } from './accountList';
import { AppointmentDraft, dayLayersAtom, useDayLayers, useDayToast } from './layerState';
import { dayTitle, durationWords } from './dayWords';
import { useTaskRooms } from './QuickAdd';
import { useAppointments } from './useDayChanges';
import * as css from './Day.css';

const MINUTE = 60_000;
const STEP = 15;
const MAX_TITLE = 200;
/** In minutes: by quarters to two hours, then by the half hour to twelve. */
const LENGTHS = [
  ...Array.from({ length: 8 }, (_, index) => (index + 1) * STEP),
  ...Array.from({ length: 20 }, (_, index) => 150 + index * 30),
];

const minuteOf = (ts: number) => new Date(ts).getHours() * 60 + new Date(ts).getMinutes();
const at = (day: number, minute: number) => {
  const date = new Date(day);
  return date.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
};

/** Chooses the day of the appointment in the form under it. */
export function AppointmentDay({ draft }: { draft: AppointmentDraft }) {
  const { back, replace } = useDayLayers();
  return (
    <div className={css.Form}>
      <Calendar
        value={draft.start}
        onPick={(day) => {
          const start = at(day.getTime(), minuteOf(draft.start));
          back();
          replace({
            kind: 'appointment',
            draft: { ...draft, start, end: start + (draft.end - draft.start) },
          });
        }}
      />
    </div>
  );
}

/** Makes or changes one of the person's own appointments. */
export function AppointmentForm({ draft }: { draft: AppointmentDraft }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const alive = useAlive();
  const toast = useDayToast();
  const store = useStore();
  const { open, push, replace, close } = useDayLayers();
  const { save, remove } = useAppointments();
  const rooms = useTaskRooms();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [title, setTitle] = useState(draft.title ?? '');
  const [start, setStart] = useState(draft.start);
  const [length, setLength] = useState(Math.round((draft.end - draft.start) / MINUTE));
  const [room, setRoom] = useState(draft.room ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);

  const minute = minuteOf(start);
  const starts = Array.from({ length: (24 * 60) / STEP }, (_, index) => index * STEP);
  if (!starts.includes(minute)) starts.push(minute);
  const lengths = LENGTHS.includes(length) ? LENGTHS : [...LENGTHS, length];
  const ascending = (a: number, b: number) => a - b;

  /** The day has a step of its own, so back leaves only that; what was typed waits under it. */
  const pickDay = () => {
    const { ref, was = draft } = draft;
    const typed = { ref, was, title, room, start, end: start + length * MINUTE };
    replace({ kind: 'appointment', draft: typed });
    push({ kind: 'appointment_day', draft: typed });
  };
  const problem = (failure: unknown): string => {
    const reason = failure instanceof AccountListError && failure.reason;
    if (reason === 'full') return t('Day.appointment.full');
    return t(reason === 'outdated' ? 'Reminders.outdated' : 'Day.failed');
  };
  const submit = async (evt: FormEvent) => {
    evt.preventDefault();
    const name = title.trim();
    if (busy || !name) return;
    setBusy(true);
    setError(undefined);
    try {
      const what = { title: name, ...(room && { room }) };
      const end = start + length * MINUTE;
      const { ref, listed } = await save(what, start, end, draft.ref);
      close();
      const { ref: known, was = draft } = draft;
      const undo = known
        ? async () => {
            const old = { title: was.title ?? name, room: was.room };
            await (
              await save(old, was.start, was.end, known)
            ).listed;
          }
        : () => remove(ref);
      toast(t(known ? 'Day.appointment.changed' : 'Day.appointment.created'), () => {
        undo().catch(() => toast(t('Day.failed')));
      });
      listed.catch((failure) => {
        toast(problem(failure));
        // What was typed isn't lost, unless something else is open by now.
        if (store.get(dayLayersAtom).length > 0) return;
        open({ kind: 'appointment', draft: { ref: known, was, ...what, start, end } });
      });
    } catch (failure) {
      if (alive()) setError(problem(failure));
    } finally {
      if (alive()) setBusy(false);
    }
  };

  return (
    <form className={css.Form} onSubmit={submit} data-appointment-form>
      <label className={css.Field} htmlFor={`${id}-title`}>
        <span className={css.Label}>{t('Day.appointment.name')}</span>
        <input
          id={`${id}-title`}
          className={css.Select}
          value={title}
          maxLength={MAX_TITLE}
          autoComplete="off"
          enterKeyHint="done"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the first thing to write.
          autoFocus={!draft.title}
          onChange={(evt) => setTitle(evt.currentTarget.value)}
        />
      </label>
      <div className={css.Field}>
        <span className={css.Label} id={`${id}-day`}>
          {t('Day.appointment.day')}
        </span>
        <button
          type="button"
          className={classNames(css.Select, css.SelectButton)}
          aria-labelledby={`${id}-day ${id}-day-value`}
          onClick={pickDay}
        >
          <span id={`${id}-day-value`} className={css.Cut}>
            {dayTitle(i18n.language, calendarDay(start))}
          </span>
          <Icon size="100" src={Icons.Calendar} />
        </button>
      </div>
      <div className={css.Pair}>
        <label className={css.Field} htmlFor={`${id}-start`}>
          <span className={css.Label}>{t('Day.appointment.starts')}</span>
          <select
            id={`${id}-start`}
            className={css.Select}
            value={minute}
            onChange={(evt) => setStart(at(start, Number(evt.currentTarget.value)))}
          >
            {starts.sort(ascending).map((each) => (
              <option key={each} value={each}>
                {time(at(start, each))}
              </option>
            ))}
          </select>
        </label>
        <label className={css.Field} htmlFor={`${id}-end`}>
          <span className={css.Label}>{t('Day.appointment.ends')}</span>
          <select
            id={`${id}-end`}
            className={css.Select}
            value={length}
            onChange={(evt) => setLength(Number(evt.currentTarget.value))}
          >
            {[...lengths].sort(ascending).map((each) => (
              <option key={each} value={each}>
                {`${time(start + each * MINUTE)} (${durationWords(t, each * MINUTE)})`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rooms.length > 0 && (
        <label className={css.Field} htmlFor={`${id}-room`}>
          <span className={css.Label}>{t('Day.appointment.room')}</span>
          <select
            id={`${id}-room`}
            className={css.Select}
            value={room}
            onChange={(evt) => setRoom(evt.currentTarget.value)}
          >
            <option value="">{t('Day.appointment.no_room')}</option>
            {rooms.map(({ roomId, name }) => (
              <option key={roomId} value={roomId}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={css.FormNote}>
        {t('Day.appointment.private')} {room && t('Day.appointment.not_invited')}
      </p>
      {error && (
        <p role="alert" className={css.Failed}>
          {error}
        </p>
      )}
      <div className={css.FormEnd}>
        <button
          type="submit"
          className={classNames(css.Button, css.ButtonMain, css.ButtonWide)}
          disabled={busy || !title.trim()}
        >
          {busy && t('Tasks.saving')}
          {!busy && t(draft.ref ? 'Day.appointment.save' : 'Day.appointment.create')}
        </button>
      </div>
    </form>
  );
}

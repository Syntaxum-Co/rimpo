import React, { FormEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Icon, IconSrc, Input } from 'folds';
import classNames from 'classnames';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { UserAvatar } from '../../components/user-avatar';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useRoomMembers } from '../../hooks/useRoomMembers';
import { matchesPerson, Person } from '../../pages/client/phone/data/people';
import { ThemeKind, useTheme } from '../../hooks/useTheme';
import { haptic } from '../../plugins/android/ui';
import { mxcUrlToHttp } from '../../utils/matrix';
import { getMemberAvatarMxc } from '../../utils/room';
import { getMessageText } from '../room/message/messageActions';
import * as pickerCss from '../room/forward/ForwardPicker.css';
import {
  buildTask,
  CalendarDate,
  cleanTitle,
  isCalendarDate,
  MAX_TASK_TITLE,
  Task,
  TaskChange,
} from './taskContent';
import { addDays, calendarDay, formatDay, nextMonday } from './taskDates';
import type { TaskEditorTarget } from './taskEditorAtom';
import { dayLabel, ownerName, taskWords } from './taskWords';
import { useSendTaskChange } from './useTask';
import * as css from './TaskForm.css';

export type TaskStep = 'task' | 'owner' | 'due';

/** People shown at once; anyone else is found by name. */
const MAX_PEOPLE = 60;
/** With fewer people than this, looking is faster than typing. */
const SEARCH_FROM = 8;

function PersonFace({ room, person }: { room: Room; person: Person }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const mxc = person.avatarMxc ?? getMemberAvatarMxc(room, person.userId);
  const src = mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined;
  return (
    <Avatar size="300" radii="Pill" aria-hidden>
      <UserAvatar userId={person.userId} src={src} alt={person.name} />
    </Avatar>
  );
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className={classNames(pickerCss.OptionMark, on && pickerCss.OptionMarkOn)} aria-hidden>
      {on && <Icon size="50" src={Icons.Check} />}
    </span>
  );
}

type OwnerStepProps = {
  room: Room;
  selected: string;
  /** Someone likely, right after yourself: who wrote the message. */
  likely?: string;
  onSelect: (userId: string) => void;
};
function OwnerStep({ room, selected, likely, onSelect }: OwnerStepProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const members = useRoomMembers(mx, room.roomId);
  const [query, setQuery] = useState('');
  const me = mx.getSafeUserId();

  const people = useMemo(() => {
    const rank = ({ userId }: Person) => {
      if (userId === me) return 0;
      return userId === likely ? 1 : 2;
    };
    return members
      .filter(({ membership }) => membership === 'join')
      .map(({ userId }) => ({ userId, name: ownerName(room, userId) }))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }, [members, room, me, likely]);
  const shown = people.filter((person) => matchesPerson(person, query)).slice(0, MAX_PEOPLE);

  return (
    <>
      {people.length >= SEARCH_FROM && (
        <Input
          className={pickerCss.Search}
          variant="Background"
          size="400"
          radii="300"
          outlined
          value={query}
          onChange={(evt) => setQuery(evt.currentTarget.value)}
          placeholder={t('Tasks.find_person')}
          aria-label={t('Tasks.find_person')}
          before={<Icon size="50" src={Icons.Search} />}
        />
      )}
      <div className={css.List} role="radiogroup" aria-label={t('Tasks.owner')}>
        {shown.map((person) => (
          <button
            key={person.userId}
            type="button"
            role="radio"
            aria-checked={person.userId === selected}
            className={css.Row}
            onClick={() => onSelect(person.userId)}
          >
            <PersonFace room={room} person={person} />
            <span className={css.RowText}>
              <span className={css.RowName}>{person.name}</span>
              {person.userId === me && <span className={css.RowNote}>{t('Tasks.you')}</span>}
            </span>
            <Mark on={person.userId === selected} />
          </button>
        ))}
        {shown.length === 0 && <p className={pickerCss.Empty}>{t('Tasks.no_person')}</p>}
      </div>
    </>
  );
}

type DueStepProps = {
  due: CalendarDate | undefined;
  onSelect: (due: CalendarDate | undefined) => void;
  onDone: () => void;
};
function DueStep({ due, onSelect, onDone }: DueStepProps) {
  const { t, i18n } = useTranslation();
  const dateId = useId();
  const dark = useTheme().kind === ThemeKind.Dark;
  const today = calendarDay(Date.now());
  const choices: { label: string; day: CalendarDate | undefined }[] = [
    { label: t('Tasks.no_date'), day: undefined },
    { label: t('Tasks.today'), day: today },
    { label: t('Tasks.tomorrow'), day: addDays(today, 1) },
    { label: t('Tasks.next_week'), day: nextMonday(today) },
  ];
  const [custom, setCustom] = useState(!choices.some(({ day }) => day === due));

  return (
    <>
      <div className={css.List} role="radiogroup" aria-label={t('Tasks.due_date')}>
        {choices.map(({ label, day }) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={!custom && day === due}
            className={css.Row}
            onClick={() => {
              onSelect(day);
              onDone();
            }}
          >
            <span className={css.RowText}>
              <span className={css.RowName}>{label}</span>
              {day && (
                <span className={css.RowNote}>{formatDay(day, i18n.language, today, 'long')}</span>
              )}
            </span>
            <Mark on={!custom && day === due} />
          </button>
        ))}
        <div className={css.Row}>
          <label htmlFor={dateId} className={classNames(css.RowText, css.RowName)}>
            {t('Tasks.other_date')}
          </label>
          <input
            id={dateId}
            type="date"
            className={css.DateField}
            // The calendar the browser draws, and its icon.
            style={{ colorScheme: dark ? 'dark' : 'light' }}
            min={today}
            max="9999-12-31"
            defaultValue={custom ? due : undefined}
            onChange={(evt) => {
              const { value } = evt.currentTarget;
              setCustom(isCalendarDate(value));
              onSelect(isCalendarDate(value) ? value : undefined);
            }}
          />
        </div>
      </div>
      {custom && (
        <button type="button" className={pickerCss.Send} onClick={onDone}>
          {t('Tasks.use_date')}
        </button>
      )}
    </>
  );
}

type ChoiceRowProps = {
  leading: React.ReactNode;
  label: string;
  value: string;
  onClick: () => void;
};
function ChoiceRow({ leading, label, value, onClick }: ChoiceRowProps) {
  return (
    <button type="button" className={css.Row} onClick={onClick}>
      {leading}
      <span className={css.RowText}>
        <span className={css.RowNote}>{label}</span>
        <span className={css.RowName}>{value}</span>
      </span>
      <span className={css.Chevron}>
        <Icon size="200" src={Icons.ChevronRight} />
      </span>
    </button>
  );
}

function RowIcon({ src }: { src: IconSrc }) {
  return (
    <span className={css.RowIcon}>
      <Icon size="200" src={src} />
    </span>
  );
}

type TaskFormProps = {
  target: TaskEditorTarget;
  step: TaskStep;
  onStep: (step: TaskStep) => void;
  onDone: () => void;
};

/**
 * Makes a task, or gives one another owner or date. Choosing an owner or a date takes the
 * form's place and comes back by itself.
 */
export function TaskForm({ target, step, onStep, onDone }: TaskFormProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const sendChange = useSendTaskChange();
  const { room } = target;
  const editing = 'taskId' in target ? target : undefined;
  const source = 'taskId' in target ? undefined : target.source;
  const openThread = 'taskId' in target || source ? undefined : target.thread;
  const me = mx.getSafeUserId();

  const [title, setTitle] = useState(() =>
    cleanTitle((source && getMessageText(room, source)) ?? '')
  );
  const [owner, setOwner] = useState(editing?.state.owner ?? me);
  const [due, setDue] = useState<CalendarDate | undefined>(editing?.state.due);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    const borders = element.offsetHeight - element.clientHeight;
    element.style.height = `${element.scrollHeight + borders}px`;
  }, [title, step]);

  if (step === 'owner') {
    return (
      <div className={css.Form}>
        <OwnerStep
          room={room}
          selected={owner}
          likely={source?.getSender()}
          onSelect={(userId) => {
            setOwner(userId);
            onStep('task');
          }}
        />
      </div>
    );
  }
  if (step === 'due') {
    return (
      <div className={css.Form}>
        <DueStep due={due} onSelect={setDue} onDone={() => onStep('task')} />
      </div>
    );
  }

  const change: TaskChange = {
    ...(editing && owner !== editing.state.owner && { owner }),
    ...(editing && due !== editing.state.due && { due: due ?? null }),
  };
  const ready = editing ? Object.keys(change).length > 0 : cleanTitle(title) !== '';

  const create = () => {
    const task: Task = { title: cleanTitle(title), owner, due, source: source?.getId() };
    // A message that starts a thread is in the room itself, and so is the task made from it.
    const isRoot = source?.threadRootId === source?.getId();
    const thread = source && !isRoot ? source.threadRootId : openThread;
    const words = taskWords(t, i18n.language, room, task);
    return mx.sendMessage(room.roomId, buildTask(task, words, me, thread) as never);
  };

  const submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (editing) await sendChange(room, editing.taskId, editing.state.title, change);
      else await create();
      haptic('confirm');
      if (alive()) onDone();
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setBusy(false);
    }
  };

  const idle = editing ? t('Tasks.save') : t('Tasks.create');
  const face = { userId: owner, name: ownerName(room, owner) };
  return (
    <form className={css.Form} onSubmit={submit}>
      {editing ? (
        <p className={css.Fixed} dir="auto">
          {editing.state.title}
        </p>
      ) : (
        <textarea
          ref={area}
          rows={1}
          className={css.Title}
          value={title}
          maxLength={MAX_TASK_TITLE}
          placeholder={t('Tasks.title_placeholder')}
          aria-label={t('Tasks.title_label')}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- an empty task starts with its words.
          autoFocus={!title}
          onChange={(evt) => setTitle(evt.currentTarget.value.replace(/\n/g, ' '))}
          onKeyDown={(evt) => {
            if (evt.key === 'Enter' && !evt.nativeEvent.isComposing) submit(evt);
          }}
        />
      )}
      <div className={css.Rows}>
        <ChoiceRow
          leading={<PersonFace room={room} person={face} />}
          label={t('Tasks.owner')}
          value={owner === me ? t('Tasks.you') : face.name}
          onClick={() => onStep('owner')}
        />
        <ChoiceRow
          leading={<RowIcon src={Icons.Calendar} />}
          label={t('Tasks.due_date')}
          value={due ? dayLabel(t, i18n.language, due, Date.now()) : t('Tasks.no_date')}
          onClick={() => onStep('due')}
        />
      </div>
      <div className={pickerCss.Footer}>
        {failed && (
          <p className={pickerCss.Failed} role="alert">
            {t('Tasks.failed')}
          </p>
        )}
        <button type="submit" className={pickerCss.Send} disabled={!ready || busy}>
          {busy ? t('Tasks.saving') : idle}
        </button>
      </div>
    </form>
  );
}

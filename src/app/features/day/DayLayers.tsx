import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../icons';
import { getDayNotePath } from '../../pages/pathUtils';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import type { CalendarEvent } from '../calendar/calendarApi';
import { groupByDay } from '../calendar/agendaDays';
import { CalendarLayer } from '../calendar/CalendarLayer';
import { formatTime } from '../calendar/eventWords';
import { calendarDay } from '../tasks/taskDates';
import { DateStep, DueStep, OwnerStep } from '../tasks/TaskForm';
import type { TaskRef } from '../tasks/taskIndex';
import type { CalendarDate, TaskChange } from '../tasks/taskContent';
import { useMyTasks } from '../tasks/useMyTasks';
import { useSendTaskChange } from '../tasks/useTask';
import { ownerName } from '../tasks/taskWords';
import { TASK_SLOTS } from './accountList';
import { AppointmentDay, AppointmentForm } from './AppointmentForm';
import { DayToastText } from './DayToast';
import { DayLayer, dayLayersAtom, useDayLayers, useDayToast } from './layerState';
import { Gap, planDay } from './dayPlan';
import { dueWords, durationWords } from './dayWords';
import { EventActions } from './EventActions';
import { QuickAdd } from './QuickAdd';
import { TaskFacts, useMyTask } from './TaskFacts';
import { useAccountList } from './useAccountList';
import { useDayEvents } from './useDayEvents';
import { useSlots } from './useDayChanges';
import { useReserve } from './useReserve';
import { useTellChange } from './useTellChange';
import * as taskCss from '../tasks/TaskForm.css';
import * as css from './Day.css';

const HOUR_MS = 60 * 60_000;
const nextHour = () => Math.ceil(Date.now() / HOUR_MS) * HOUR_MS;

/** The green button's choices. */
function CreateMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { open, close } = useDayLayers();
  const choices = [
    {
      icon: Icons.Tasks,
      name: t('Day.create.task'),
      onClick: () => open({ kind: 'new_task' }),
    },
    {
      icon: Icons.Calendar,
      name: t('Day.create.appointment'),
      onClick: () =>
        open({ kind: 'appointment', draft: { start: nextHour(), end: nextHour() + HOUR_MS } }),
    },
    {
      icon: Icons.Notes,
      name: t('Day.create.note'),
      onClick: () => {
        close();
        navigate(getDayNotePath('new'));
      },
    },
  ];
  return (
    <div className={css.Choices}>
      {choices.map(({ icon, name, onClick }) => (
        <button key={name} type="button" className={css.Choice} onClick={onClick}>
          <Icon size="200" src={icon} />
          <span className={css.ChoiceName}>{name}</span>
        </button>
      ))}
    </div>
  );
}

/** Which task takes some free time. */
function ReserveList({ from, to }: Gap) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { groups } = useMyTasks();
  const { close } = useDayLayers();
  const reserve = useReserve();
  const tasks = groups.flatMap((group) => group.tasks);
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const now = Date.now();
  return (
    <>
      <p className={classNames(css.FormNote, css.LayerNote)}>
        {t('Day.reserve_text', { from: time(from), to: time(to) })}
      </p>
      {tasks.length === 0 && (
        <p className={classNames(css.Nothing, css.LayerNote)}>
          <strong className={css.NothingTitle}>{t('Tasks.empty_title')}</strong>
          {t('Day.reserve_none')}
        </p>
      )}
      <div className={css.Choices}>
        {tasks.map(({ key, room, eventId, state }) => (
          <button
            key={key}
            type="button"
            className={css.Choice}
            onClick={() => {
              close();
              reserve({ room_id: room.roomId, event_id: eventId }, { from, to });
            }}
          >
            <Icon size="200" src={Icons.Tasks} />
            <span className={css.ChoiceText}>
              <span className={css.ChoiceName} dir="auto">
                {state.title}
              </span>
              <span className={css.ChoiceNote}>
                {state.due ? dueWords(t, i18n.language, state.due, now) : t('Tasks.no_date')}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

/** When today a task gets its hour. */
function SlotChoice({ task }: { task: TaskRef }) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const today = calendarDay(Date.now());
  const { events } = useDayEvents(today, today);
  const { back } = useDayLayers();
  const reserve = useReserve();
  const { release } = useSlots();
  const toast = useDayToast();
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const slot = useAccountList(TASK_SLOTS).find(({ event_id: id }) => id === task.event_id);
  // Its own time counts as free, so it can move by less than an hour.
  const others = events.filter(
    ({ own }) => !(own?.kind === 'slot' && own.ref.event_id === task.event_id)
  );
  const { rows } = planDay(groupByDay(others, { first: today, last: today })[0].events, Date.now());
  const gaps = rows.flatMap((row) => (row.kind === 'gap' ? [row] : []));
  return (
    <div className={css.Choices}>
      {gaps.length === 0 && (
        <p className={classNames(css.FormNote, css.LayerNote)}>{t('Day.slot.no_time')}</p>
      )}
      {gaps.map(({ from, to }) => (
        <button
          key={to}
          type="button"
          className={css.Choice}
          onClick={() => {
            back();
            reserve(task, { from, to });
          }}
        >
          <Icon size="200" src={Icons.RecentClock} />
          <span className={css.ChoiceText}>
            <span className={css.ChoiceName}>{time(from)}</span>
            <span className={css.ChoiceNote}>
              {t('Day.free_for', { time: durationWords(t, to - from) })}
            </span>
          </span>
        </button>
      ))}
      {slot && slot.end_ts > Date.now() && (
        <button
          type="button"
          className={css.Choice}
          onClick={() => {
            back();
            toast(t('Day.slot.released'), () => {
              reserve(task, { from: slot.start_ts, to: slot.end_ts });
            });
            release(task).catch(() => toast(t('Day.failed')));
          }}
        >
          <Icon size="200" src={Icons.Cross} />
          <span className={css.ChoiceName}>{t('Day.slot.release')}</span>
        </button>
      )}
    </div>
  );
}

/** Who has a task, or when it is due. */
function TaskStep({ kind, task }: { kind: 'owner' | 'due' | 'due_date'; task: TaskRef }) {
  const { t, i18n } = useTranslation();
  const { back, push } = useDayLayers();
  const tell = useTellChange();
  const send = useSendTaskChange();
  const mine = useMyTask(task);
  if (!mine) return null;
  const { room, eventId, state } = mine;
  const leave = () => {
    back();
    if (kind === 'due_date') back();
  };
  const change = (next: TaskChange, before: TaskChange, said: string) => {
    leave();
    tell(send(room, eventId, state.title, next), said, () =>
      send(room, eventId, state.title, before)
    );
  };
  const selectDue = (due: CalendarDate | undefined) => {
    if (due === state.due) {
      leave();
      return;
    }
    const day = due ? dueWords(t, i18n.language, due, Date.now()) : t('Tasks.no_date');
    change({ due: due ?? null }, { due: state.due ?? null }, t('Day.task.due_changed', { day }));
  };
  return (
    <div className={taskCss.Form}>
      {kind === 'due' && (
        <DueStep
          due={state.due}
          onSelect={selectDue}
          onOther={() => push({ kind: 'due_date', task })}
        />
      )}
      {kind === 'due_date' && <DateStep due={state.due} onSelect={selectDue} />}
      {kind === 'owner' && (
        <OwnerStep
          room={room}
          selected={state.owner}
          likely={undefined}
          onSelect={(owner) => {
            if (owner === state.owner) back();
            else {
              const name = ownerName(room, owner);
              change({ owner }, { owner: state.owner }, t('Day.task.given', { name }));
            }
          }}
        />
      )}
    </div>
  );
}

/** Closes by itself when the task it shows is finished elsewhere. */
function TaskLayer({ task }: { task: TaskRef }) {
  const { t } = useTranslation();
  const mine = useMyTask(task);
  const { close } = useDayLayers();
  if (!mine) {
    return <p className={classNames(css.Nothing, css.LayerNote)}>{t('Day.task.gone')}</p>;
  }
  return <TaskFacts task={mine} onDone={close} onLeave={close} />;
}

const TITLES: Record<DayLayer['kind'], string> = {
  create: 'Day.create.title',
  new_task: 'Day.tasks.new',
  task: 'Tasks.task',
  owner: 'Tasks.owner',
  due: 'Tasks.due_date',
  due_date: 'Tasks.due_date',
  slot: 'Day.slot.choose',
  reserve: 'Day.reserve_title',
  appointment: 'Day.appointment.new',
  appointment_day: 'Day.appointment.day',
  event: 'Calendar.event',
};

const OWN_TITLES: Record<NonNullable<CalendarEvent['own']>['kind'], string> = {
  appointment: 'Day.create.appointment',
  slot: 'Day.slot.for_task',
  reminder: 'Reminders.reminder',
  scheduled: 'Day.scheduled',
};

function LayerBody({ layer }: { layer: DayLayer }) {
  const { close } = useDayLayers();
  switch (layer.kind) {
    case 'create':
      return <CreateMenu />;
    case 'new_task':
      return (
        <div className={css.Form}>
          <QuickAdd initial={layer.text} due={layer.due} autoFocus tall onAdded={close} />
        </div>
      );
    case 'task':
      return <TaskLayer task={layer.task} />;
    case 'owner':
    case 'due':
    case 'due_date':
      return <TaskStep kind={layer.kind} task={layer.task} />;
    case 'slot':
      return <SlotChoice task={layer.task} />;
    case 'reserve':
      return <ReserveList from={layer.from} to={layer.to} />;
    case 'appointment':
      return <AppointmentForm draft={layer.draft} />;
    case 'appointment_day':
      return <AppointmentDay draft={layer.draft} />;
    default:
      return <EventActions event={layer.event} />;
  }
}

/** The one sheet, or dialog, of My day. */
export function DayLayers() {
  const { t } = useTranslation();
  const layers = useAtomValue(dayLayersAtom);
  const { back, close } = useDayLayers();
  const layer = layers[layers.length - 1];
  // Keeps its words while the sheet slides out.
  const [last, setLast] = useState(layer);
  useEffect(() => {
    if (layer) setLast(layer);
  }, [layer]);
  // Nothing stays open behind another place.
  useEffect(() => close, [close]);
  const shown = layer ?? last;
  if (!shown) return null;
  const titleOf = () => {
    if (shown.kind === 'appointment' && shown.draft.ref) return 'Day.appointment.edit';
    if (shown.kind === 'event' && shown.event.own) return OWN_TITLES[shown.event.own.kind];
    return TITLES[shown.kind];
  };
  return (
    <CalendarLayer
      open={!!layer}
      title={t(titleOf())}
      onBack={layers.length > 1 ? back : undefined}
      steps={layers.length - 1}
      onClose={close}
    >
      <LayerBody key={`${shown.kind} ${layers.length}`} layer={shown} />
      {/* While it slides out, the page has it again. */}
      {layer && <DayToastText className={css.ToastInSheet} />}
    </CalendarLayer>
  );
}

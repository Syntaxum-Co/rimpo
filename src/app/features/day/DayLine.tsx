import React, { CSSProperties, DragEvent, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { eventKey, isNow } from '../calendar/agendaDays';
import { eventIcon, eventTitle, formatTime } from '../calendar/eventWords';
import type { TaskRef } from '../tasks/taskIndex';
import { useDayLayers } from './layerState';
import { DayPlan, Gap, isMoment, TimedItem } from './dayPlan';
import { durationWords } from './dayWords';
import { NextActions } from './NextUp';
import { TASK_DRAG_TYPE } from './TaskRow';
import { useReserve } from './useReserve';
import * as css from './Day.css';

type ItemRowProps = { item: TimedItem; now: number; next?: boolean; over?: boolean };
function ItemRow({ item, now, next, over }: ItemRowProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { open } = useDayLayers();
  const { event, from, to } = item;
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const icon = eventIcon(event);
  const title = eventTitle(t, event);
  const done = event.own?.kind === 'slot' && event.own.done;
  const facts = [
    event.place,
    event.tentative && t('Calendar.tentative'),
    event.free && t('Calendar.free'),
  ].filter(Boolean);
  const quiet = next && css.NextQuiet;

  return (
    <li
      className={classNames(css.Item, next && css.Next, over && css.ItemOver)}
      data-day-item={event.own?.kind ?? event.service}
      data-next={next || undefined}
    >
      <span className={css.ItemTime}>
        <time dateTime={new Date(from).toISOString()}>{time(from)}</time>
        {!isMoment(item) && (
          <time className={classNames(css.ItemEnd, quiet)} dateTime={new Date(to).toISOString()}>
            {time(to)}
          </time>
        )}
      </span>
      <span className={classNames(css.ItemMark, quiet)} aria-hidden>
        {icon ? (
          <Icon size="200" src={icon} />
        ) : (
          <span
            className={classNames(
              css.Bar,
              event.tentative && css.BarMaybe,
              (event.free || over) && css.BarQuiet
            )}
          />
        )}
      </span>
      <div style={{ minWidth: 0 }}>
        {next && (
          <p className={classNames(css.ItemFacts, quiet)}>
            {isNow(event, now)
              ? t('Calendar.now')
              : t('Day.in_time', { time: durationWords(t, from - now) })}
          </p>
        )}
        <h3
          className={classNames(
            css.ItemTitle,
            next && css.NextTitle,
            (over || done) && css.Dimmed,
            done && css.Struck
          )}
          dir="auto"
        >
          {title}
        </h3>
        {facts.length > 0 && (
          <p className={classNames(css.ItemFacts, quiet)}>{facts.join(' · ')}</p>
        )}
        {next && <NextActions item={item} />}
      </div>
      <button
        type="button"
        className={classNames(css.IconButton, css.ItemMore, quiet)}
        aria-label={t('Day.more_about', { title })}
        onClick={() => open({ kind: 'event', event })}
      >
        <Icon size="200" src={Icons.HorizontalDots} />
      </button>
    </li>
  );
}

const readTask = (evt: DragEvent): TaskRef | undefined => {
  try {
    const value = JSON.parse(evt.dataTransfer.getData(TASK_DRAG_TYPE)) as Partial<TaskRef>;
    if (typeof value.room_id === 'string' && typeof value.event_id === 'string') {
      return { room_id: value.room_id, event_id: value.event_id };
    }
  } catch {
    // Something else was dropped.
  }
  return undefined;
};

/** Time with nothing in it. A task dropped on it, or chosen from its button, takes an hour. */
function FreeRow({ from, to }: Gap) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { open } = useDayLayers();
  const reserve = useReserve();
  const [over, setOver] = useState(false);
  const holdsTask = (evt: DragEvent) => evt.dataTransfer.types.includes(TASK_DRAG_TYPE);
  return (
    <li
      className={classNames(css.Free, over && css.FreeOver)}
      data-free
      onDragOver={(evt) => {
        if (!holdsTask(evt)) return;
        evt.preventDefault();
        const { dataTransfer } = evt;
        dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(evt) => {
        setOver(false);
        if (!holdsTask(evt)) return;
        evt.preventDefault();
        const task = readTask(evt);
        if (task) reserve(task, { from, to });
      }}
    >
      <time dateTime={new Date(from).toISOString()}>
        {formatTime(from, i18n.language, hour24Clock)}
      </time>
      <span>{t('Day.free_for', { time: durationWords(t, to - from) })}</span>
      <button
        type="button"
        className={classNames(css.Button, css.ButtonPlain, css.ButtonSmall)}
        aria-label={t('Day.reserve_at', { time: formatTime(from, i18n.language, hour24Clock) })}
        onClick={() => open({ kind: 'reserve', from, to })}
      >
        {t('Day.reserve')}
      </button>
    </li>
  );
}

type DayLineProps = {
  plan: DayPlan;
  now: number;
  /** There is something else to do today, so nothing left by the hour isn't the end of it. */
  quiet: boolean;
};

/** Today hour by hour: what is over, now, what comes next and where there is time. */
export function DayLine({ plan, now, quiet }: DayLineProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { open } = useDayLayers();
  const [early, setEarly] = useState(false);
  const { whole, earlier, rows } = plan;
  return (
    <>
      {whole.map(({ event }) => (
        <button
          key={eventKey(event)}
          type="button"
          className={css.Whole}
          onClick={() => open({ kind: 'event', event })}
        >
          <strong className={css.Cut}>{eventTitle(t, event)}</strong>
          <span className={css.Muted}>{t('Calendar.all_day')}</span>
        </button>
      ))}
      {earlier.length > 0 && (
        <button
          type="button"
          className={css.Early}
          aria-expanded={early}
          onClick={() => setEarly(!early)}
        >
          <span className={css.EarlyMark}>
            <Icon size="100" src={Icons.ChevronRight} />
          </span>
          {t('Day.earlier', { count: earlier.length })}
        </button>
      )}
      <ul
        className={css.Rows}
        // Times with AM or PM are wider. All rows line up.
        style={{ '--day-time': hour24Clock ? undefined : '4.375rem' } as CSSProperties}
      >
        {early &&
          earlier.map((item) => <ItemRow key={eventKey(item.event)} item={item} now={now} over />)}
        <li className={css.Now} data-day-now>
          <time dateTime={new Date(now).toISOString()}>
            <span className={css.Hidden}>{t('Calendar.now')} </span>
            {formatTime(now, i18n.language, hour24Clock)}
          </time>
        </li>
        {rows.map((row) =>
          row.kind === 'item' ? (
            <ItemRow key={eventKey(row.item.event)} item={row.item} now={now} next={row.next} />
          ) : (
            <FreeRow key={`free ${row.to}`} from={row.from} to={row.to} />
          )
        )}
        {rows.length === 0 && !quiet && <li className={css.Nothing}>{t('Day.nothing_left')}</li>}
      </ul>
    </>
  );
}

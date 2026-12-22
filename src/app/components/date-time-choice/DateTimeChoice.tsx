import React, { useId, useState } from 'react';
import dayjs from 'dayjs';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import {
  MINUTE_MS,
  addMonths,
  atTime,
  dayStart,
  formatWhen,
  getPresets,
  monthCells,
} from './dateTime';
import * as css from './DateTimeChoice.css';

type DateTimeChoiceProps = {
  /** Called with a time in the future, in ms: a suggested one, or one picked and confirmed. */
  onChoose: (ts: number) => void;
  /** The label of the picker's button, with the time picked: "Schedule · Tomorrow, 09:00". */
  confirmLabel: (when: string) => string;
  /** The latest time allowed. */
  max?: number;
  /** Where the picker starts; tomorrow morning by default. */
  initial?: number;
  /** Something is being done with a chosen time: nothing else can be chosen. */
  busy?: boolean;
};

/**
 * Choosing a time in the future: suggested times that apply at once, or a calendar and a clock.
 * Everything is in the person's time zone. The parent has `config.space.S400` at its sides.
 */
export function DateTimeChoice({
  onChoose,
  confirmLabel,
  max = Infinity,
  initial,
  busy,
}: DateTimeChoiceProps) {
  const { t, i18n } = useTranslation();
  const timeId = useId();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [now] = useState(Date.now);
  const [picking, setPicking] = useState(false);
  const [value, setValue] = useState(() => {
    const start = initial ?? atTime(dayStart(now, 1).getTime(), 9);
    return Math.min(start, max);
  });
  const [month, setMonth] = useState(value);
  const when = (ts: number) => formatWhen(ts, i18n.language, hour24Clock, now);

  if (!picking) {
    return (
      <div className={css.Presets}>
        {getPresets(now, max).map(({ id, ts }) => (
          <button
            key={id}
            type="button"
            className={css.Preset}
            disabled={busy}
            onClick={() => onChoose(ts)}
          >
            <span>{t(`DateTimeChoice.${id}`)}</span>
            <span className={css.PresetTime}>{when(ts)}</span>
          </button>
        ))}
        <button
          type="button"
          className={css.Preset}
          disabled={busy}
          onClick={() => setPicking(true)}
        >
          <span>{t('DateTimeChoice.pick')}</span>
          <span className={css.PresetTime}>
            <Icon size="100" src={Icons.ChevronRight} />
          </span>
        </button>
      </div>
    );
  }

  const picked = new Date(value);
  const weekStart = dayjs().startOf('week').day();
  const monthStart = addMonths(month, 0);
  const today = dayStart(now).getTime();
  const pickDay = (day: Date) =>
    setValue(atTime(day.getTime(), picked.getHours(), picked.getMinutes()));
  const hourLabel = (hour: number) =>
    new Intl.DateTimeFormat(i18n.language, {
      hour: hour24Clock ? '2-digit' : 'numeric',
      hourCycle: hour24Clock ? 'h23' : 'h12',
    }).format(new Date(2026, 0, 1, hour));
  const zone = new Intl.DateTimeFormat(i18n.language, { timeZoneName: 'long' })
    .formatToParts(value)
    .find(({ type }) => type === 'timeZoneName')?.value;

  return (
    <div className={css.Picker}>
      <div>
        <div className={css.Month}>
          <h3 className={css.MonthName} aria-live="polite">
            {new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(
              month
            )}
          </h3>
          <button
            type="button"
            className={css.MonthButton}
            aria-label={t('DateTimeChoice.previous_month')}
            disabled={monthStart <= today}
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <Icon size="200" src={Icons.ChevronLeft} />
          </button>
          <button
            type="button"
            className={css.MonthButton}
            aria-label={t('DateTimeChoice.next_month')}
            disabled={addMonths(month, 1) > max}
            onClick={() => setMonth(addMonths(month, 1))}
          >
            <Icon size="200" src={Icons.ChevronRight} />
          </button>
        </div>
        <div className={css.Grid}>
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} className={css.Weekday} aria-hidden>
              {dayjs()
                .day((weekStart + index) % 7)
                .format('dd')}
            </span>
          ))}
          {monthCells(month, weekStart).map((day, index) =>
            day ? (
              <button
                key={day.getTime()}
                type="button"
                className={css.Day}
                aria-label={new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' }).format(
                  day
                )}
                aria-pressed={day.getTime() === dayStart(value).getTime()}
                aria-current={day.getTime() === today ? 'date' : undefined}
                disabled={day.getTime() < today || day.getTime() > max}
                onClick={() => pickDay(day)}
              >
                {day.getDate()}
              </button>
            ) : (
              // eslint-disable-next-line react/no-array-index-key
              <span key={`blank-${index}`} />
            )
          )}
        </div>
      </div>
      <div className={css.Time} role="group" aria-labelledby={timeId}>
        <span className={css.TimeLabel}>
          <span id={timeId}>{t('DateTimeChoice.time')}</span>
          {zone && <span className={css.TimeZone}>{zone}</span>}
        </span>
        <select
          className={css.TimeSelect}
          aria-label={t('Common.hour')}
          value={picked.getHours()}
          onChange={(evt) =>
            setValue(atTime(value, Number(evt.currentTarget.value), picked.getMinutes()))
          }
        >
          {Array.from({ length: 24 }, (_, hour) => (
            <option key={hour} value={hour}>
              {hourLabel(hour)}
            </option>
          ))}
        </select>
        <select
          className={css.TimeSelect}
          aria-label={t('Common.minutes')}
          value={picked.getMinutes()}
          onChange={(evt) =>
            setValue(atTime(value, picked.getHours(), Number(evt.currentTarget.value)))
          }
        >
          {Array.from({ length: 60 }, (_, minute) => (
            <option key={minute} value={minute}>
              {String(minute).padStart(2, '0')}
            </option>
          ))}
        </select>
      </div>
      <div className={css.Actions}>
        <button
          type="button"
          className={css.Back}
          disabled={busy}
          onClick={() => setPicking(false)}
        >
          {t('DateTimeChoice.back')}
        </button>
        <button
          type="button"
          className={css.Confirm}
          disabled={busy || value < Date.now() + MINUTE_MS / 2 || value > max}
          onClick={() => onChoose(value)}
        >
          {confirmLabel(when(value))}
        </button>
      </div>
    </div>
  );
}

import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import * as css from './DateTimeChoice.css';

type TimeOfDayProps = {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
  /** Under the label, such as the time zone. */
  note?: string;
};

/** A clock: the hour and the minutes, each a list. */
export function TimeOfDay({ hour, minute, onChange, note }: TimeOfDayProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const hourLabel = (value: number) =>
    new Intl.DateTimeFormat(i18n.language, {
      hour: hour24Clock ? '2-digit' : 'numeric',
      hourCycle: hour24Clock ? 'h23' : 'h12',
    }).format(new Date(2026, 0, 1, value));

  return (
    <div className={css.Time} role="group" aria-labelledby={id}>
      <span className={css.TimeLabel}>
        <span id={id}>{t('DateTimeChoice.time')}</span>
        {note && <span className={css.TimeZone}>{note}</span>}
      </span>
      <select
        className={css.TimeSelect}
        aria-label={t('Common.hour')}
        value={hour}
        onChange={(evt) => onChange(Number(evt.currentTarget.value), minute)}
      >
        {Array.from({ length: 24 }, (_, value) => (
          <option key={value} value={value}>
            {hourLabel(value)}
          </option>
        ))}
      </select>
      <select
        className={css.TimeSelect}
        aria-label={t('Common.minutes')}
        value={minute}
        onChange={(evt) => onChange(hour, Number(evt.currentTarget.value))}
      >
        {Array.from({ length: 60 }, (_, value) => (
          <option key={value} value={value}>
            {String(value).padStart(2, '0')}
          </option>
        ))}
      </select>
    </div>
  );
}

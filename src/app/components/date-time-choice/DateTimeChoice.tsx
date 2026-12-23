import React, { useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { Calendar } from './Calendar';
import { MINUTE_MS, atTime, dayStart, formatWhen, getPresets } from './dateTime';
import { TimeOfDay } from './TimeOfDay';
import * as css from './DateTimeChoice.css';

type DateTimePickerProps = {
  /** Called with the time picked and confirmed, in ms. */
  onChoose: (ts: number) => void;
  /** The label of the button, with the time picked: "Schedule · Tomorrow, 09:00". */
  confirmLabel: (when: string) => string;
  onBack: () => void;
  initial: number;
  /** The latest time allowed. */
  max?: number;
  /** Something is being done with a chosen time: nothing else can be chosen. */
  busy?: boolean;
};

/** A calendar and a clock for a time in the future, in the person's time zone. */
export function DateTimePicker({
  onChoose,
  confirmLabel,
  onBack,
  initial,
  max = Infinity,
  busy,
}: DateTimePickerProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [value, setValue] = useState(Math.min(initial, max));

  const picked = new Date(value);
  const pickDay = (day: Date) =>
    setValue(atTime(day.getTime(), picked.getHours(), picked.getMinutes()));
  const zone = new Intl.DateTimeFormat(i18n.language, { timeZoneName: 'long' })
    .formatToParts(value)
    .find(({ type }) => type === 'timeZoneName')?.value;

  return (
    <div className={css.Picker}>
      <Calendar value={value} max={max} onPick={pickDay} />
      <TimeOfDay
        hour={picked.getHours()}
        minute={picked.getMinutes()}
        note={zone}
        onChange={(hour, minute) => setValue(atTime(value, hour, minute))}
      />
      <div className={css.Actions}>
        <button type="button" className={css.Back} disabled={busy} onClick={onBack}>
          {t('DateTimeChoice.back')}
        </button>
        <button
          type="button"
          className={css.Confirm}
          disabled={busy || value < Date.now() + MINUTE_MS / 2 || value > max}
          onClick={() => onChoose(value)}
        >
          {confirmLabel(formatWhen(value, i18n.language, hour24Clock))}
        </button>
      </div>
    </div>
  );
}

type DateTimeChoiceProps = Omit<DateTimePickerProps, 'onBack' | 'initial'> & {
  /** Where the picker starts; tomorrow morning by default. */
  initial?: number;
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
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [now] = useState(Date.now);
  const [picking, setPicking] = useState(false);
  const when = (ts: number) => formatWhen(ts, i18n.language, hour24Clock, now);

  if (picking) {
    return (
      <DateTimePicker
        onChoose={onChoose}
        confirmLabel={confirmLabel}
        onBack={() => setPicking(false)}
        initial={initial ?? atTime(dayStart(now, 1).getTime(), 9)}
        max={max}
        busy={busy}
      />
    );
  }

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
      <button type="button" className={css.Preset} disabled={busy} onClick={() => setPicking(true)}>
        <span>{t('DateTimeChoice.pick')}</span>
        <span className={css.PresetTime}>
          <Icon size="100" src={Icons.ChevronRight} />
        </span>
      </button>
    </div>
  );
}

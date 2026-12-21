import React, { ComponentProps } from 'react';
import { Text, as } from 'folds';
import { useTranslation } from 'react-i18next';
import {
  timeClockDigits,
  timeDayMonYear,
  timeHourMinute,
  today,
  yesterday,
} from '../../utils/time';

export type TimeProps = {
  compact?: boolean;
  /** Only the clock digits, to fit the avatar gutter; the full time is the tooltip. */
  digits?: boolean;
  ts: number;
  hour24Clock: boolean;
  dateFormatString: string;
};

/**
 * Renders a formatted timestamp, supporting compact and full display modes.
 *
 * Displays the time in hour:minute format if the message is from today, yesterday, or if `compact` is true.
 * For older messages, it shows the date and time.
 *
 * @param {number} ts - The timestamp to display.
 * @param {boolean} [compact=false] - If true, always show only the time.
 * @param {boolean} hour24Clock - Whether to use 24-hour time format.
 * @param {string} dateFormatString - Format string for the date part.
 * @returns {React.ReactElement} A <Text as="time"> element with the formatted date/time.
 */
export const Time = as<'span', TimeProps & ComponentProps<typeof Text>>(
  ({ compact, digits, hour24Clock, dateFormatString, ts, ...props }, ref) => {
    const { t } = useTranslation();
    const formattedTime = timeHourMinute(ts, hour24Clock);

    let time = '';
    if (digits) {
      time = timeClockDigits(ts, hour24Clock);
    } else if (compact) {
      time = formattedTime;
    } else if (today(ts)) {
      time = formattedTime;
    } else if (yesterday(ts)) {
      time = t('Time.yesterday_at', { time: formattedTime, defaultValue: 'Yesterday {{time}}' });
    } else {
      time = `${timeDayMonYear(ts, dateFormatString)} ${formattedTime}`;
    }

    return (
      <Text
        as="time"
        style={{ flexShrink: 0 }}
        size="T200"
        priority="300"
        title={digits ? formattedTime : undefined}
        {...props}
        ref={ref}
      >
        {time}
      </Text>
    );
  }
);

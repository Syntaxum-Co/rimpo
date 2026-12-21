import React from 'react';
import classNames from 'classnames';
import * as css from './TimelineMark.css';

type TimelineMarkProps = {
  /** A day, or a count of replies. */
  label?: string;
  isDay?: boolean;
  /** "New messages", where the unread ones start. Shares the line with the day, if both fall here. */
  unread?: string;
};

/** A place in the timeline: a hairline with a quiet chip on it, the same on desktop and phone. */
export function TimelineMark({ label, isDay, unread }: TimelineMarkProps) {
  return (
    <div
      className={classNames(css.TimelineMark, unread && css.TimelineMarkUnread)}
      role="separator"
      aria-label={[label, unread].filter(Boolean).join(', ')}
      data-day-chip-row={isDay ? '' : undefined}
    >
      {label && (
        <span className={css.MarkChip} data-day-chip={isDay ? '' : undefined}>
          {label}
        </span>
      )}
      {unread && (
        <span className={css.MarkUnreadChip} data-unread-mark="">
          {unread}
        </span>
      )}
    </div>
  );
}

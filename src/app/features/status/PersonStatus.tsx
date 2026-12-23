import React from 'react';
import { splitStatus } from './statusContent';
import { usePersonStatus } from './usePersonStatus';
import * as css from './Status.css';

/** The emoji of a person's status, beside their name. Its words are read out and on hover. */
export function StatusEmoji({ userId }: { userId?: string }) {
  const status = usePersonStatus(userId);
  if (!status) return null;
  const { emoji, words } = splitStatus(status);
  return (
    <span
      className={css.Emoji}
      role="img"
      aria-label={words || emoji}
      title={words || undefined}
      data-person-status
    >
      {emoji}
    </span>
  );
}

/** The whole status, where a person is shown alone. */
export function StatusLine({ userId, className }: { userId: string; className?: string }) {
  const status = usePersonStatus(userId);
  if (!status) return null;
  const { emoji, words } = splitStatus(status);
  return (
    <span className={className} dir="auto" data-person-status>
      {`${emoji} ${words}`.trim()}
    </span>
  );
}

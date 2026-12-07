import React from 'react';
import { Spinner } from 'folds';
import * as css from './chrome.css';

/** The connection in a header's subtitle place: a small spinner and the muted text. */
export function HeaderStatus({ text }: { text: string }) {
  return (
    <span role="status" className={css.headerStatus}>
      <Spinner variant="Secondary" size="50" aria-hidden />
      <span className={css.largeHeaderSubtitleText}>{text}</span>
    </span>
  );
}

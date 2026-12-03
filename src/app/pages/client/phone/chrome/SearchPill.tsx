import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { useRipple } from './ripple';
import * as css from './chrome.css';

export type SearchPillProps = {
  /** Shown in the pill, and its accessible name. */
  placeholder: string;
  onOpen: () => void;
};

/** A full-width, fully rounded 46 dp pill that opens the Search screen. */
export function SearchPill({ placeholder, onOpen }: SearchPillProps) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      className={classNames(css.searchPill, css.rippleHost)}
      onPointerDown={onPointerDown}
      onClick={onOpen}
    >
      <Icon src={Icons.Search} size="400" />
      <span className={css.searchPillText}>{placeholder}</span>
    </button>
  );
}

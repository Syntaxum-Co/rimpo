import React from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { useRipple } from './ripple';
import * as css from './chrome.css';

type FabProps = {
  icon: IconSrc;
  /** Accessible name. */
  label: string;
  onClick: () => void;
};

/** Floating action button: 64 dp, 22 dp radius. `PhoneShell` puts it beside the bottom bar. */
export function Fab({ icon, label, onClick }: FabProps) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      data-chrome
      className={classNames(css.fab, css.rippleHost)}
      aria-label={label}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <Icon src={icon} size="400" />
    </button>
  );
}

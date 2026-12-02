import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { Icons } from '../../../../icons';
import { workspaceNavTheme } from '../../../../../colors.css';
import { useRipple } from './ripple';
import * as css from './chrome.css';

type TopAppBarActionProps = {
  icon: IconSrc;
  /** Accessible name; phones have no hover, so there is no tooltip. */
  label: string;
  onClick: () => void;
};

/** A 48 dp icon button for the app bar (back, search, overflow). */
export function TopAppBarAction({ icon, label, onClick }: TopAppBarActionProps) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      className={classNames(css.iconButton, css.rippleHost)}
      aria-label={label}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <Icon src={icon} size="400" />
    </button>
  );
}

type TopAppBarProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Shown before the title, after the back button (e.g. the space avatar). */
  leading?: ReactNode;
  /** Usually `TopAppBarAction`s. */
  actions?: ReactNode;
  onBack?: () => void;
  /** Set while content is scrolled under the bar. */
  elevated?: boolean;
};

/** Petrol top app bar that continues under the status bar in both themes. */
export function TopAppBar({ title, subtitle, leading, actions, onBack, elevated }: TopAppBarProps) {
  return (
    <header
      data-chrome
      className={classNames(workspaceNavTheme, css.topAppBar, elevated && css.topAppBarElevated)}
    >
      <div className={css.topAppBarRow}>
        {onBack && <TopAppBarAction icon={Icons.ArrowLeft} label="Back" onClick={onBack} />}
        {leading && <div className={css.topAppBarSlot}>{leading}</div>}
        <div className={css.topAppBarHeading}>
          <h1 className={css.topAppBarTitle}>{title}</h1>
          {subtitle && <div className={css.topAppBarSubtitle}>{subtitle}</div>}
        </div>
        {actions && <div className={css.topAppBarSlot}>{actions}</div>}
      </div>
    </header>
  );
}

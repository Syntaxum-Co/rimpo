import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Icon, IconSrc } from 'folds';
import { Icons } from '../../../../icons';
import { useRipple } from './ripple';
import { HeaderStatus } from './HeaderStatus';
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
  /** The connection while it is not synced; it takes the subtitle's place. */
  status?: string;
  /** Shown before the title, after the back button (e.g. the space avatar). */
  leading?: ReactNode;
  /** Usually `TopAppBarAction`s. */
  actions?: ReactNode;
  onBack?: () => void;
  /** Set while content is scrolled under the bar. */
  elevated?: boolean;
  /** Tapping the title or subtitle calls it; the subtitle gets a chevron. */
  onHeading?: () => void;
  /** Accessible name of that tap target. */
  headingLabel?: string;
  /**
   * Takes the title's place (Search's field). The title stays as the screen's heading for
   * assistive technology only.
   */
  field?: ReactNode;
};

/**
 * Top app bar of pushed screens: the screen's own surface, continuing under the status bar,
 * with a hairline under it. Tab roots use `LargeHeader` instead.
 */
export function TopAppBar({
  title,
  subtitle,
  status,
  leading,
  actions,
  onBack,
  elevated,
  field,
  onHeading,
  headingLabel,
}: TopAppBarProps) {
  const { t } = useTranslation();
  return (
    <header data-chrome className={classNames(css.topAppBar, elevated && css.topAppBarElevated)}>
      <div className={css.topAppBarRow}>
        {onBack && (
          <TopAppBarAction icon={Icons.ArrowLeft} label={t('Phone.common.back')} onClick={onBack} />
        )}
        {leading && <div className={css.topAppBarSlot}>{leading}</div>}
        {field ? (
          <div className={css.topAppBarField}>
            <h1 className={css.visuallyHidden}>{title}</h1>
            {field}
          </div>
        ) : (
          <div
            className={classNames(css.topAppBarHeading, onHeading && css.topAppBarHeadingTappable)}
          >
            {onHeading && (
              // Spans the title and subtitle; the heading stays outside it for screen readers.
              <button
                type="button"
                className={css.topAppBarHeadingHit}
                aria-haspopup="dialog"
                aria-label={headingLabel}
                onClick={onHeading}
              />
            )}
            <h1 className={css.topAppBarTitle}>{title}</h1>
            {(status || subtitle) && (
              <div className={css.topAppBarSubtitle}>
                {status ? (
                  <HeaderStatus text={status} />
                ) : (
                  <span className={css.topAppBarSubtitleChevron}>
                    {subtitle}
                    {onHeading && <Icon src={Icons.ChevronDown} size="50" />}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
        {actions && <div className={css.topAppBarSlot}>{actions}</div>}
      </div>
    </header>
  );
}

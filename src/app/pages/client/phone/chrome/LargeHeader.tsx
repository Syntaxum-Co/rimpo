import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { useRipple } from './ripple';
import { SearchPill, SearchPillProps } from './SearchPill';
import { HeaderStatus } from './HeaderStatus';
import * as css from './chrome.css';

type LargeHeaderProps = {
  title: string;
  /** Under the title, with a chevron when `onSubtitle` is set (e.g. the workspace). */
  subtitle?: string;
  /**
   * The connection, while it is not synced ("Connecting…"). It takes the subtitle's place with
   * a small spinner, as messaging apps do, and the subtitle returns once synced.
   */
  status?: string;
  /**
   * Tapping the leading mark, the title or the subtitle calls it. The chevron follows the
   * subtitle, or the title when there is none (the title names the workspace).
   */
  onSubtitle?: () => void;
  /** Accessible name of that tap target; defaults to the subtitle. */
  subtitleLabel?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  search?: SearchPillProps;
};

/**
 * Header of the tab roots: a 26 sp title (the workspace, on Rooms), the workspace mark on
 * the left, the account on the right and a search pill below. In dark themes it fades from
 * petrol under the status bar into the content.
 */
export function LargeHeader({
  title,
  subtitle,
  status,
  onSubtitle,
  subtitleLabel,
  leading,
  trailing,
  search,
}: LargeHeaderProps) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <header data-chrome className={css.largeHeader}>
      <div className={css.largeHeaderTop}>
        <div className={css.largeHeaderMain}>
          {onSubtitle && (
            // Spans the mark and the title; the heading stays outside it for screen readers.
            <button
              ref={ref}
              type="button"
              className={classNames(css.largeHeaderHit, css.rippleHost)}
              aria-haspopup="dialog"
              aria-label={subtitleLabel ?? subtitle}
              onPointerDown={onPointerDown}
              onClick={onSubtitle}
            />
          )}
          {leading && <div className={css.largeHeaderSlot}>{leading}</div>}
          <div className={css.largeHeaderText}>
            <div className={css.largeHeaderTitleRow}>
              <h1 className={css.largeHeaderTitle}>{title}</h1>
              {onSubtitle && !subtitle && (
                <Icon className={css.largeHeaderTitleChevron} src={Icons.ChevronDown} size="200" />
              )}
            </div>
            {(status || subtitle) && (
              <div className={css.largeHeaderSubtitle}>
                {status ? (
                  <HeaderStatus text={status} />
                ) : (
                  <span className={css.largeHeaderSubtitleText}>{subtitle}</span>
                )}
                {onSubtitle && subtitle && !status && <Icon src={Icons.ChevronDown} size="100" />}
              </div>
            )}
          </div>
        </div>
        {trailing && <div className={css.largeHeaderSlot}>{trailing}</div>}
      </div>
      {search && <SearchPill placeholder={search.placeholder} onOpen={search.onOpen} />}
    </header>
  );
}

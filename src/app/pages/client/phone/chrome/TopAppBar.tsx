import React, { ReactNode, useEffect, useRef, useState } from 'react';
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
  /** Something behind it needs you. */
  dot?: boolean;
  onClick: () => void;
};

/** A 48 dp icon button for the app bar (back, search, overflow). */
export function TopAppBarAction({ icon, label, dot, onClick }: TopAppBarActionProps) {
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
      {dot && <span className={css.actionDot} aria-hidden />}
    </button>
  );
}

/**
 * Whether content of the bar's screen is scrolled under it, as Material 3 bars tint on scroll.
 * Scroll events do not bubble, so the screen listens for them while they are captured.
 */
function useScrolledUnder(): [React.RefObject<HTMLElement>, boolean] {
  const ref = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const screen = ref.current?.parentElement;
    if (!screen) return undefined;
    const onScroll = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target || target === ref.current || !screen.contains(target)) return;
      setScrolled(target.scrollTop > 0);
    };
    screen.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => screen.removeEventListener('scroll', onScroll, { capture: true });
  }, []);
  return [ref, scrolled];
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
  /** Forces the scrolled look; otherwise it follows the screen's scrolling. */
  elevated?: boolean;
  /** Tapping the title or subtitle calls it; the subtitle gets a chevron. */
  onHeading?: () => void;
  /** Accessible name of that tap target. */
  headingLabel?: string;
  /** The chevron after the subtitle (a switcher); off when the tap opens a screen. */
  headingChevron?: boolean;
  /**
   * Takes the title's place (Search's field). The title stays as the screen's heading for
   * assistive technology only.
   */
  field?: ReactNode;
};

/**
 * Top app bar of pushed screens (Material 3 small top app bar): the screen's own surface,
 * continuing under the status bar, tinted while content scrolls under it. Tab roots use
 * `LargeHeader` instead.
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
  headingChevron = true,
}: TopAppBarProps) {
  const { t } = useTranslation();
  const [ref, scrolled] = useScrolledUnder();
  return (
    <header
      ref={ref}
      data-chrome
      className={classNames(css.topAppBar, (elevated || scrolled) && css.topAppBarElevated)}
    >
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
                aria-haspopup={headingChevron ? 'dialog' : undefined}
                aria-label={headingLabel}
                onClick={onHeading}
              />
            )}
            <h1
              className={classNames(
                css.topAppBarTitle,
                (status || subtitle) && css.topAppBarTitleCompact
              )}
            >
              {title}
            </h1>
            {(status || subtitle) && (
              <div className={css.topAppBarSubtitle}>
                {status ? (
                  <HeaderStatus text={status} />
                ) : (
                  <span className={css.topAppBarSubtitleChevron}>
                    {subtitle}
                    {onHeading && headingChevron && <Icon src={Icons.ChevronDown} size="50" />}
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

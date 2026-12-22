import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { as, Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Unread } from '../../../types/matrix/room';
import { IconLift, PopIn } from '../../styles/Motion.css';
import { UnreadBadge, useUnreadLabel } from '../unread-badge';
import * as css from './Sidebar.css';

type SidebarNavButtonProps = {
  icon: IconSrc;
  label: string;
  active?: boolean;
  /** Counts on the icon's corner; also read out after the label. */
  unread?: Pick<Unread, 'total' | 'highlight'>;
  /** How the icon answers hover: a class of `styles/Motion.css`. */
  gesture?: string;
  /** The icon rings once when the count goes up. */
  rings?: boolean;
};

/** A main destination of the icon rail: an icon with its name under it. */
export const SidebarNavButton = as<'button', SidebarNavButtonProps>(
  (
    {
      as: AsButton = 'button',
      className,
      icon,
      label,
      active,
      unread,
      gesture = IconLift,
      rings,
      ...props
    },
    ref
  ) => {
    const unreadLabel = useUnreadLabel();
    const { t } = useTranslation();
    const total = unread?.total ?? 0;
    const lastTotal = useRef(total);
    // Counts the rings: a new key plays the animation again, and 0 has not rung yet.
    const [ringing, setRinging] = useState(0);
    useEffect(() => {
      if (total > lastTotal.current) setRinging((count) => count + 1);
      lastTotal.current = total;
    }, [total]);
    return (
      <AsButton
        type={AsButton === 'button' ? 'button' : undefined}
        className={classNames(css.SidebarNavButton, gesture, className)}
        aria-label={
          unread ? t('Desktop.shell.with_unread', { label, unread: unreadLabel(unread) }) : label
        }
        aria-current={active ? 'page' : undefined}
        data-active={!!active}
        {...props}
        ref={ref}
      >
        <span className={css.SidebarNavIcon}>
          <span
            key={`glyph-${ringing}`}
            className={rings && ringing > 0 ? css.RingOnce : css.SidebarNavGlyph}
          >
            <Icon size="300" src={icon} filled={active} />
          </span>
          {unread && (
            <span key={`badge-${total}`} className={classNames(css.SidebarNavBadge, PopIn)}>
              <UnreadBadge highlight={unread.highlight > 0} count={unread.total} />
            </span>
          )}
        </span>
        <span className={css.SidebarNavLabel}>{label}</span>
      </AsButton>
    );
  }
);

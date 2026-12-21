import React from 'react';
import classNames from 'classnames';
import { as, Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Unread } from '../../../types/matrix/room';
import { UnreadBadge, useUnreadLabel } from '../unread-badge';
import * as css from './Sidebar.css';

type SidebarNavButtonProps = {
  icon: IconSrc;
  label: string;
  active?: boolean;
  /** Counts on the icon's corner; also read out after the label. */
  unread?: Pick<Unread, 'total' | 'highlight'>;
};

/** A main destination of the icon rail: an icon with its name under it. */
export const SidebarNavButton = as<'button', SidebarNavButtonProps>(
  ({ as: AsButton = 'button', className, icon, label, active, unread, ...props }, ref) => {
    const unreadLabel = useUnreadLabel();
    const { t } = useTranslation();
    return (
      <AsButton
        type={AsButton === 'button' ? 'button' : undefined}
        className={classNames(css.SidebarNavButton, className)}
        aria-label={
          unread ? t('Desktop.shell.with_unread', { label, unread: unreadLabel(unread) }) : label
        }
        aria-current={active ? 'page' : undefined}
        data-active={!!active}
        {...props}
        ref={ref}
      >
        <span className={css.SidebarNavIcon}>
          <Icon size="300" src={icon} filled={active} />
          {unread && (
            <span className={css.SidebarNavBadge}>
              <UnreadBadge highlight={unread.highlight > 0} count={unread.total} />
            </span>
          )}
        </span>
        <span className={css.SidebarNavLabel}>{label}</span>
      </AsButton>
    );
  }
);

import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import * as css from './states.css';

export { textButton } from './states.css';

/** An empty state's action: a label and what a tap does. */
export type EmptyAction = { label: string; onClick: () => void };

type EmptyStateProps = {
  icon: IconSrc;
  title: string;
  /** One short line. */
  text: string;
  /** The main way forward, as a mint pill. */
  action?: EmptyAction;
  /** Another way forward, as a text button under the pill. */
  secondary?: EmptyAction;
  /** Inside a section or sheet, rather than filling a list. */
  compact?: boolean;
};

/**
 * A list with nothing to show: a mint glyph on a soft tile, a title, one line of text and up
 * to two actions, centered in the free space.
 */
export function EmptyState({ icon, title, text, action, secondary, compact }: EmptyStateProps) {
  return (
    <div className={classNames(css.empty, compact && css.emptyCompact)} data-empty-state>
      <span className={css.emptyIcon} data-empty-icon aria-hidden>
        <Icon src={icon} size={compact ? '400' : '500'} />
      </span>
      <h2 className={css.emptyTitle}>{title}</h2>
      <p className={css.emptyText}>{text}</p>
      {(action || secondary) && (
        <div className={css.emptyActions}>
          {action && (
            <button type="button" className={css.emptyPrimary} onClick={action.onClick}>
              {action.label}
            </button>
          )}
          {secondary && (
            <button type="button" className={css.textButton} onClick={secondary.onClick}>
              {secondary.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type NoticeProps = {
  children: ReactNode;
  /** Usually a `textButton`. */
  action?: ReactNode;
  role?: 'alert' | 'status';
};

/** An inline note over a list ("Couldn't load…"), with an optional action. */
export function Notice({ children, action, role = 'alert' }: NoticeProps) {
  return (
    <div role={role} className={css.notice}>
      <span className={css.noticeText}>{children}</span>
      {action}
    </div>
  );
}

type SkeletonRowsProps = { count?: number; avatar: keyof typeof css.skeletonAvatar };

/** Placeholder rows in the v2 row shape while a list loads. */
export function SkeletonRows({ count = 4, avatar }: SkeletonRowsProps) {
  return (
    <div aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={css.skeletonRow}>
          <span className={css.skeletonAvatar[avatar]} />
          <span className={css.skeletonText}>
            <span className={css.skeletonLine} />
            <span className={css.skeletonLineLong} />
          </span>
        </div>
      ))}
    </div>
  );
}

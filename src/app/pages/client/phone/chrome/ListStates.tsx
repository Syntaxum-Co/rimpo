import React, { ReactNode } from 'react';
import { Icon, IconSrc } from 'folds';
import * as css from './states.css';

export { textButton } from './states.css';

type EmptyStateProps = { icon: IconSrc; title: string; text: string };

/** A list with nothing to show: a mint glyph on the raised surface, a title and a hint. */
export function EmptyState({ icon, title, text }: EmptyStateProps) {
  return (
    <div className={css.empty}>
      <span className={css.emptyIcon}>
        <Icon src={icon} size="400" />
      </span>
      <h2 className={css.emptyTitle}>{title}</h2>
      <span className={css.emptyText}>{text}</span>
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

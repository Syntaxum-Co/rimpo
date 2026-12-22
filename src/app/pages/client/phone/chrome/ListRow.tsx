import React, { PointerEvent, ReactNode } from 'react';
import classNames from 'classnames';
import { haptic } from '../../../../plugins/android/ui';
import { useLongPress } from '../../../../hooks/useLongPress';
import { useRipple } from './ripple';
import * as css from './chrome.css';

type ListRowProps = {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Non-interactive content only (time, badge, check): the whole row is the button. */
  trailing?: ReactNode;
  onClick?: () => void;
  onLongPress?: () => void;
  height?: 56 | 72;
  /** Removes or leaves something: red, under a divider. Put these rows last. */
  critical?: boolean;
};

/** A list row with ripple, and a 500 ms long-press that ticks and swallows the next click. */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  onLongPress,
  height = 72,
  critical,
}: ListRowProps) {
  const { ref, onPointerDown: ripple } = useRipple<HTMLButtonElement>();
  const longPress = useLongPress<HTMLButtonElement>(
    onLongPress
      ? () => {
          haptic('tick');
          onLongPress();
        }
      : undefined
  );

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    ripple(event);
    longPress.onPointerDown(event);
  };

  const content = (
    <>
      {leading && <span className={css.listRowLeading}>{leading}</span>}
      <span className={css.listRowContent}>
        <span className={css.listRowText}>
          <span className={css.listRowTitle}>{title}</span>
          {subtitle && <span className={css.listRowSubtitle}>{subtitle}</span>}
        </span>
        {trailing && <span className={css.listRowTrailing}>{trailing}</span>}
      </span>
    </>
  );

  const className = classNames(
    css.listRow,
    css.listRowHeight[height],
    critical && css.listRowCritical
  );

  if (!onClick && !onLongPress) {
    return <div className={className}>{content}</div>;
  }

  return (
    <button
      ref={ref}
      type="button"
      className={classNames(className, css.rippleHost)}
      {...longPress}
      onPointerDown={handlePointerDown}
      onClick={onClick}
    >
      {content}
    </button>
  );
}

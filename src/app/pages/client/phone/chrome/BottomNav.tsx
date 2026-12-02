import React, { MouseEvent } from 'react';
import classNames from 'classnames';
import { Link } from 'react-router-dom';
import { Icon, IconSrc } from 'folds';
import { useRipple } from './ripple';
import * as css from './chrome.css';

export type BottomNavItem = {
  key: string;
  label: string;
  icon: IconSrc;
  to: string;
  badge?: number;
};

const badgeText = (count: number): string => (count > 99 ? '99+' : String(count));

type BottomNavSelect = (key: string, event: MouseEvent<HTMLAnchorElement>) => void;

function BottomNavLink({
  item,
  active,
  onSelect,
}: {
  item: BottomNavItem;
  active: boolean;
  onSelect?: BottomNavSelect;
}) {
  const { ref, onPointerDown } = useRipple<HTMLSpanElement>();
  const badge = item.badge && item.badge > 0 ? badgeText(item.badge) : undefined;

  return (
    <Link
      to={item.to}
      // By default tab switches replace the entry, so back does not walk through tabs.
      replace
      className={css.bottomNavItem}
      aria-current={active ? 'page' : undefined}
      aria-label={badge ? `${item.label}, ${badge} unread` : undefined}
      onPointerDown={onPointerDown}
      onClick={onSelect && ((event) => onSelect(item.key, event))}
    >
      <span className={css.bottomNavIcon}>
        <span
          ref={ref}
          className={classNames(
            css.bottomNavPill,
            css.rippleHost,
            active && css.bottomNavPillActive
          )}
        />
        <Icon className={css.bottomNavGlyph} src={item.icon} size="400" filled={active} />
        {badge && (
          <span className={css.bottomNavBadge} aria-hidden>
            {badge}
          </span>
        )}
      </span>
      <span className={css.bottomNavLabel}>{item.label}</span>
    </Link>
  );
}

type BottomNavProps = {
  items: BottomNavItem[];
  activeKey: string;
  /** Called on a tap; call `event.preventDefault()` to navigate some other way. */
  onSelect?: BottomNavSelect;
};

/** Tab bar: icon over an always-visible label, pill behind the active icon. */
export function BottomNav({ items, activeKey, onSelect }: BottomNavProps) {
  return (
    <nav aria-label="Primary" data-chrome className={css.bottomNav}>
      {items.map((item) => (
        <BottomNavLink
          key={item.key}
          item={item}
          active={item.key === activeKey}
          onSelect={onSelect}
        />
      ))}
    </nav>
  );
}

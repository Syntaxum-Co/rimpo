import React from 'react';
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

function BottomNavLink({ item, active }: { item: BottomNavItem; active: boolean }) {
  const { ref, onPointerDown } = useRipple<HTMLSpanElement>();
  const badge = item.badge && item.badge > 0 ? badgeText(item.badge) : undefined;

  return (
    <Link
      to={item.to}
      // Tab switches replace the entry: they crossfade and back does not walk through tabs.
      replace
      className={css.bottomNavItem}
      aria-current={active ? 'page' : undefined}
      aria-label={badge ? `${item.label}, ${badge} unread` : undefined}
      onPointerDown={onPointerDown}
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
};

/** Tab bar: icon over an always-visible label, pill behind the active icon. */
export function BottomNav({ items, activeKey }: BottomNavProps) {
  return (
    <nav aria-label="Primary" data-chrome className={css.bottomNav}>
      {items.map((item) => (
        <BottomNavLink key={item.key} item={item} active={item.key === activeKey} />
      ))}
    </nav>
  );
}

import React, { MouseEvent, useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icon, IconSrc } from 'folds';
import { useRipple } from './ripple';
import * as css from './chrome.css';

export type BottomNavItem = {
  key: string;
  label: string;
  icon: IconSrc;
  to: string;
  badge?: number;
  /** Something it counts mentions you: the badge is coral. */
  mention?: boolean;
  /** Something new needs attention on this tab: a small coral dot. */
  dot?: boolean;
  /** How the icon answers being chosen. */
  gesture?: keyof typeof css.bottomNavGesture;
  /** How many things need attention: the icon answers once each time it goes up. */
  waiting?: number;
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
  const { t } = useTranslation();
  const { ref, onPointerDown } = useRipple<HTMLSpanElement>();
  const badge = item.badge && item.badge > 0 ? badgeText(item.badge) : undefined;
  const [moving, setMoving] = useState(false);
  const waiting = item.waiting ?? 0;
  const lastWaiting = useRef(waiting);
  useEffect(() => {
    if (waiting > lastWaiting.current) setMoving(true);
    lastWaiting.current = waiting;
  }, [waiting]);
  let name: string | undefined;
  if (badge) name = t('Phone.nav.tab_unread', { label: item.label, unread: badge });
  else if (item.dot) name = t('Phone.nav.tab_new', { label: item.label });

  return (
    <Link
      to={item.to}
      // By default tab switches replace the entry, so back does not walk through tabs.
      replace
      className={css.bottomNavItem}
      aria-current={active ? 'page' : undefined}
      aria-label={name}
      onPointerDown={onPointerDown}
      onClick={(event) => {
        if (!active) setMoving(true);
        onSelect?.(item.key, event);
      }}
    >
      {/* Cuts the ripple to the tab's shape, and not the badge, which may reach past it. */}
      <span ref={ref} className={classNames(css.bottomNavRipple, css.rippleHost)} aria-hidden />
      <span
        className={classNames(
          css.bottomNavIcon,
          moving && item.gesture && css.bottomNavGesture[item.gesture]
        )}
        onAnimationEnd={() => setMoving(false)}
      >
        <Icon src={item.icon} size="400" filled={active} />
        {badge && (
          <span className={css.bottomNavBadge} data-mention={item.mention} aria-hidden>
            {badge}
          </span>
        )}
      </span>
      <span className={css.bottomNavLabel}>{item.label}</span>
      {item.dot && !badge && <span className={css.bottomNavDot} data-activity-dot aria-hidden />}
    </Link>
  );
}

type BottomNavProps = {
  items: BottomNavItem[];
  activeKey: string;
  /** Called on a tap; call `event.preventDefault()` to navigate some other way. */
  onSelect?: BottomNavSelect;
};

/** Floating pill of tabs: icon over an always-visible label, a mint pill behind the active one. */
export function BottomNav({ items, activeKey, onSelect }: BottomNavProps) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('Phone.nav.label')} data-chrome className={css.bottomNav}>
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

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Text } from 'folds';
import { Icons } from '../../../icons';
import type { StatItem, Trend } from './workData';
import { formatNumber } from './workFormat';
import * as css from './work.css';

const TREND_ICON = { up: Icons.ArrowTop, down: Icons.ArrowBottom, flat: Icons.ArrowRight };
const TREND_NAME: Record<Trend, string> = {
  up: 'Agents.work.trend_up',
  down: 'Agents.work.trend_down',
  flat: 'Agents.work.trend_flat',
};

/**
 * Figures side by side. The arrow is a direction, not a judgment: whether more is better is the
 * reader's call, so it has no color.
 */
export function AgentStats({ items }: { items: StatItem[] }) {
  const { t, i18n } = useTranslation();
  return (
    <dl className={css.stats} data-work="stats">
      {items.map((item, index) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={index} className={css.stat}>
          <Text as="dt" size="T200" className={css.muted}>
            {item.label}
          </Text>
          <dd className={typeof item.value === 'number' ? css.statNumber : css.statValue}>
            {typeof item.value === 'number'
              ? formatNumber(item.value, i18n.language, item)
              : [item.value, item.unit ?? item.currency].filter(Boolean).join('\u00a0')}
          </dd>
          {(item.change || item.trend) && (
            <Text as="dd" size="T200" className={css.statChange}>
              {item.trend && (
                <Icon
                  size="50"
                  src={TREND_ICON[item.trend]}
                  className={css.statTrend}
                  role="img"
                  aria-label={t(TREND_NAME[item.trend])}
                />
              )}
              <span className={css.muted}>{item.change}</span>
            </Text>
          )}
        </div>
      ))}
    </dl>
  );
}

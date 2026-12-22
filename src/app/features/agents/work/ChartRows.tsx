import React, { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import type { ChartData } from './workData';
import { formatNumber } from './workFormat';
import { SeriesMark, seriesSlot } from './SeriesMark';
import * as css from './work.css';

type ChartRowsProps = {
  chart: ChartData;
  /** How many of the labels to draw. */
  count: number;
  /** Whether the names are short enough to stand beside their bars. */
  beside: boolean;
  titleId: string;
  summaryId: string;
};

/**
 * Bars that lie down, for names that don't fit under a column: the whole name, the bar and its
 * value, so nothing has to be chosen to be read.
 */
export function ChartRows({ chart, count, beside, titleId, summaryId }: ChartRowsProps) {
  const { t, i18n } = useTranslation();
  const { labels, series } = chart;
  const known = series.flatMap(({ values }) => values).filter((value) => value !== null);
  const min = Math.min(0, ...known);
  const span = Math.max(0, ...known) - min || 1;
  const marked = series.length > 1;

  return (
    <div
      role="img"
      aria-labelledby={titleId}
      aria-describedby={summaryId}
      className={classNames(css.rows, marked && css.rowsMarked, beside && css.rowsBeside)}
    >
      {labels.slice(0, count).map((label, index) => (
        // eslint-disable-next-line react/no-array-index-key
        <Fragment key={index}>
          <span className={beside ? css.rowLabel : css.rowLabelAbove}>{label}</span>
          {series.map(({ values }, seriesIndex) => {
            const slot = seriesSlot(seriesIndex);
            const value = values[index];
            return (
              // eslint-disable-next-line react/no-array-index-key
              <Fragment key={seriesIndex}>
                {marked && <SeriesMark slot={slot} />}
                <span className={css.track}>
                  {!!value && (
                    <span
                      className={classNames(
                        css.trackBar,
                        css.bar[slot],
                        value < 0 ? css.trackBack : css.trackForward
                      )}
                      style={{
                        width: `${(Math.abs(value) / span) * 100}%`,
                        ...(value < 0
                          ? { right: `${(1 + min / span) * 100}%` }
                          : { left: `${(-min / span) * 100}%` }),
                      }}
                    />
                  )}
                  {min < 0 && (
                    <span className={css.trackZero} style={{ left: `${(-min / span) * 100}%` }} />
                  )}
                </span>
                <span className={css.rowValue}>
                  {value === null
                    ? t('Agents.work.no_value')
                    : formatNumber(value, i18n.language, chart)}
                </span>
              </Fragment>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

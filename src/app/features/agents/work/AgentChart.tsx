import React, { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'folds';
import { ChartData, chartTable } from './workData';
import { formatNumber } from './workFormat';
import { chartScale, fitsColumns } from './chartScale';
import { usePlotMetrics } from './usePlotMetrics';
import { ChartPlot, plotWidth } from './ChartPlot';
import { ChartRows } from './ChartRows';
import { SeriesMark, seriesSlot } from './SeriesMark';
import { FigureActions, FigureButton } from './FigureActions';
import { WorkTable } from './AgentTable';
import * as css from './work.css';

const FIRST_BARS = 12;

type ChartFigureProps = { chart: ChartData; titleId: string; summaryId: string; phone?: boolean };

/** The drawing with its legend, where the values of the chosen point are read. */
function ChartFigure({ chart, titleId, summaryId, phone }: ChartFigureProps) {
  const { t, i18n } = useTranslation();
  const plotRef = useRef<HTMLDivElement>(null);
  const metrics = usePlotMetrics(plotRef);
  const [hovered, setHovered] = useState<number>();
  const [chosen, setChosen] = useState<number>();
  const [all, setAll] = useState(false);
  const { kind, labels, series } = chart;
  const { language } = i18n;

  const empty = series.every(({ values }) => values.every((value) => value === null));
  const upright =
    !!metrics &&
    (kind === 'line' ||
      fitsColumns(
        labels.map(metrics.measure),
        series.length,
        plotWidth(chartScale(chart), chart, metrics, language)
      ));
  // An edit of the message can leave fewer points than there were.
  const wanted = hovered ?? chosen;
  const shown = upright && wanted !== undefined && wanted < labels.length ? wanted : undefined;
  const valueAt = (values: (number | null)[], index: number) => {
    const value = values[index];
    return value === null ? t('Agents.work.no_value') : formatNumber(value, language, chart);
  };

  const several = series.length > 1;
  const firstCount = Math.max(4, Math.floor(FIRST_BARS / series.length));

  if (empty) {
    return (
      <Text size="T200" className={css.muted}>
        {t('Agents.work.no_values')}
      </Text>
    );
  }
  return (
    <>
      <div ref={plotRef} className={css.plot}>
        {metrics && upright && (
          <ChartPlot
            chart={chart}
            metrics={metrics}
            language={language}
            titleId={titleId}
            summaryId={summaryId}
            shown={shown}
            onHover={setHovered}
            onChoose={(index) => setChosen(index === chosen ? undefined : index)}
          />
        )}
        {metrics && !upright && (
          <ChartRows
            chart={chart}
            count={all ? labels.length : firstCount}
            titleId={titleId}
            summaryId={summaryId}
          />
        )}
      </div>
      {metrics && !upright && labels.length > firstCount && (
        <div className={css.actions}>
          <FigureButton phone={phone} expanded={all} onClick={() => setAll(!all)}>
            {all ? t('Agents.work.show_less') : t('Agents.work.show_all', { total: labels.length })}
          </FigureButton>
        </div>
      )}
      {(upright || several) && (
        <div className={css.readout} data-chart-readout>
          {upright && (
            <Text as="div" size="T200" className={css.readoutPoint}>
              {shown === undefined ? (
                <span className={css.muted}>{t('Agents.work.choose_point')}</span>
              ) : (
                <>
                  <span>{labels[shown]}</span>
                  {!several && (
                    <span className={css.value}>{valueAt(series[0].values, shown)}</span>
                  )}
                </>
              )}
            </Text>
          )}
          {several && (
            <ul className={css.legend}>
              {series.map(({ label, values }, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <Text as="li" size="T200" key={index} className={css.legendItem}>
                  <SeriesMark slot={seriesSlot(index)} className={css.legendMark} />
                  <span className={css.legendLabel}>{label}</span>
                  {shown !== undefined && (
                    <span className={css.value}>{valueAt(values, shown)}</span>
                  )}
                </Text>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

type AgentChartProps = { chart: ChartData; phone?: boolean };

/** A chart with its title and summary, and the same numbers as a table one button away. */
export function AgentChart({ chart, phone }: AgentChartProps) {
  const { t } = useTranslation();
  const id = useId();
  const titleId = `${id}title`;
  const summaryId = `${id}summary`;
  const [asTable, setAsTable] = useState(false);
  const labelColumn = t('Agents.work.label_column');
  const table = useMemo(() => chartTable(chart, labelColumn), [chart, labelColumn]);

  return (
    <div className={css.figure} data-work="chart">
      <div className={css.caption}>
        <Text as="h4" size="T300" id={titleId} className={css.title}>
          {chart.title}
        </Text>
        <Text as="p" size="T200" id={summaryId} className={css.muted}>
          {chart.summary}
        </Text>
      </div>
      {asTable ? (
        <WorkTable table={table} titleId={titleId} phone={phone} />
      ) : (
        <ChartFigure chart={chart} titleId={titleId} summaryId={summaryId} phone={phone} />
      )}
      <FigureActions table={table} name={chart.title} phone={phone}>
        <FigureButton phone={phone} onClick={() => setAsTable(!asTable)}>
          {t(asTable ? 'Agents.work.show_chart' : 'Agents.work.show_table')}
        </FigureButton>
      </FigureActions>
    </div>
  );
}

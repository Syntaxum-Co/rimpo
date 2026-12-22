import React, { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'folds';
import { ChartData, chartTable } from './workData';
import { formatNumber } from './workFormat';
import { fitsColumns } from './chartScale';
import { usePlotMetrics } from './usePlotMetrics';
import { ChartPlot, columnCaps, plotWidth } from './ChartPlot';
import { ChartRows } from './ChartRows';
import { SeriesMark, seriesSlot } from './SeriesMark';
import { FigureHeader, ShowAll } from './FigureHeader';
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

  const upright =
    !!metrics &&
    (kind === 'line' ||
      fitsColumns(labels.map(metrics.measure), series.length, plotWidth(chart, metrics, language)));
  const caps = metrics && upright ? columnCaps(chart, metrics, language) : undefined;
  const beside =
    !!metrics &&
    series.length === 1 &&
    // Names are drawn a size larger than what is measured.
    labels.every((label) => metrics.measure(label) * 1.2 <= metrics.width * 0.3);
  // An edit of the message can leave fewer points than there were.
  const wanted = hovered ?? chosen;
  const shown =
    upright && !caps && wanted !== undefined && wanted < labels.length ? wanted : undefined;
  const valueAt = (values: (number | null)[], index: number) => {
    const value = values[index];
    return value === null ? t('Agents.work.no_value') : formatNumber(value, language, chart);
  };

  const several = series.length > 1;
  const firstCount = Math.max(4, Math.floor(FIRST_BARS / series.length));
  // Wide enough for the longest name with its longest value, so choosing moves nothing.
  const legendWidth =
    several && metrics
      ? Math.max(...series.map(({ label }) => metrics.measure(label))) +
        1.15 *
          Math.max(
            ...series.flatMap(({ values }) =>
              values.map((_value, index) => metrics.measure(valueAt(values, index)))
            )
          ) +
        32
      : 0;

  const legend = several && (
    <ul
      className={css.legend}
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${legendWidth}px), 1fr))`,
      }}
    >
      {series.map(({ label, values }, index) => (
        // eslint-disable-next-line react/no-array-index-key
        <Text as="li" size="T200" key={index} className={css.legendItem}>
          <SeriesMark slot={seriesSlot(index)} className={css.legendMark} />
          <span className={css.legendLabel}>{label}</span>
          {shown !== undefined && <span className={css.value}>{valueAt(values, shown)}</span>}
        </Text>
      ))}
    </ul>
  );

  return (
    <>
      {metrics && !upright && legend}
      <div ref={plotRef} className={css.plot}>
        {metrics && upright && (
          <ChartPlot
            chart={chart}
            metrics={metrics}
            language={language}
            titleId={titleId}
            summaryId={summaryId}
            caps={caps}
            shown={shown}
            onHover={setHovered}
            onChoose={(index) => setChosen(index === chosen ? undefined : index)}
          />
        )}
        {metrics && !upright && (
          <ChartRows
            chart={chart}
            count={all ? labels.length : firstCount}
            beside={beside}
            titleId={titleId}
            summaryId={summaryId}
          />
        )}
      </div>
      {metrics && !upright && labels.length > firstCount && (
        <ShowAll all={all} total={labels.length} phone={phone} onClick={() => setAll(!all)} />
      )}
      {upright && !caps && (
        <div className={css.readout} data-chart-readout>
          <Text as="div" size="T200" className={css.readoutPoint}>
            {shown === undefined ? (
              <span className={css.muted}>{t('Agents.work.choose_point')}</span>
            ) : (
              <>
                <span>{labels[shown]}</span>
                {!several && <span className={css.value}>{valueAt(series[0].values, shown)}</span>}
              </>
            )}
          </Text>
          {legend}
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
  const empty = chart.series.every(({ values }) => values.every((value) => value === null));
  const table = useMemo(() => chartTable(chart, labelColumn), [chart, labelColumn]);

  return (
    <div className={css.figure} data-work="chart">
      <div className={css.caption}>
        <FigureHeader
          title={chart.title}
          titleId={titleId}
          table={table}
          phone={phone}
          asTable={asTable}
          onSwitch={() => setAsTable(!asTable)}
        />
        <Text as="p" size="T200" id={summaryId} className={css.muted}>
          {chart.summary}
        </Text>
      </div>
      {asTable && <WorkTable table={table} titleId={titleId} phone={phone} />}
      {!asTable && !empty && (
        <ChartFigure chart={chart} titleId={titleId} summaryId={summaryId} phone={phone} />
      )}
      {!asTable && empty && (
        <Text size="T200" className={css.muted}>
          {t('Agents.work.no_values')}
        </Text>
      )}
    </div>
  );
}

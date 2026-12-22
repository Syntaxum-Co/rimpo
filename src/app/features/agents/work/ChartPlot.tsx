import React, { MouseEvent, PointerEvent } from 'react';
import type { ChartData } from './workData';
import type { PlotMetrics } from './usePlotMetrics';
import { formatNumber, formatTicks } from './workFormat';
import { BAR_GAP, chartScale, columnWidth, lineSegments, placeLabels, Scale } from './chartScale';
import { SeriesShape, seriesSlot } from './SeriesMark';
import * as css from './work.css';

// At the default text size; everything grows with the reader's text.
const FONT_SIZE = 12;
const PLOT_HEIGHT = 160;
const MAX_LABEL_WIDTH = 96;
// Between two markers on the same line, so that a long line stays a line.
const MARKER_SPACING = 28;

/** The start of a text that fits in `max` pixels; the readout always has all of it. */
const shorten = (text: string, max: number, measure: PlotMetrics['measure']): string => {
  if (measure(text) <= max) return text;
  let length = text.length - 1;
  while (length > 1 && measure(`${text.slice(0, length)}…`) > max) length -= 1;
  return `${text.slice(0, length).trimEnd()}…`;
};

/** A column from the zero line, its far end rounded. Height is never less than a visible line. */
const columnPath = (x: number, width: number, zero: number, end: number): string => {
  const up = end <= zero;
  const height = Math.max(1.5, Math.abs(zero - end));
  const r = Math.min(4, width / 2, height);
  const tip = up ? zero - height : zero + height;
  const inner = up ? tip + r : tip - r;
  return [
    `M${x} ${zero}V${inner}`,
    `Q${x} ${tip} ${x + r} ${tip}`,
    `H${x + width - r}`,
    `Q${x + width} ${tip} ${x + width} ${inner}`,
    `V${zero}Z`,
  ].join('');
};

type ChartPlotProps = {
  chart: ChartData;
  metrics: PlotMetrics;
  language: string;
  titleId: string;
  summaryId: string;
  /** The point whose values are read out. */
  shown?: number;
  onHover: (index: number | undefined) => void;
  onChoose: (index: number) => void;
};

/** The width left for the plot beside the axis' labels. */
export const plotWidth = (
  { ticks }: Scale,
  chart: ChartData,
  { width, measure }: PlotMetrics,
  language: string
): number => width - Math.max(...formatTicks(ticks, language, chart).map(measure)) - 8;

/**
 * Columns or lines over one axis, in real pixels. Choosing a point only tells which one: a tap
 * is a click, so a long press and a swipe on the message pass through untouched.
 */
export function ChartPlot({
  chart,
  metrics,
  language,
  titleId,
  summaryId,
  shown,
  onHover,
  onChoose,
}: ChartPlotProps) {
  const { kind, labels, series, unit } = chart;
  const { width, fontSize, measure } = metrics;
  const size = fontSize / FONT_SIZE;
  const lineHeight = 16 * size;
  const scale = chartScale(chart);
  const tickLabels = formatTicks(scale.ticks, language, chart);
  const inner = plotWidth(scale, chart, metrics, language);
  const left = width - inner;
  const band = inner / labels.length;

  // One series of columns says its values itself when every one has the room.
  const caps =
    kind === 'bar' && series.length === 1
      ? series[0].values.map((value) =>
          value === null ? '' : formatNumber(value, language, chart)
        )
      : [];
  const capped = caps.length > 0 && caps.every((cap) => measure(cap) <= band - 4);
  // Written once over the axis; percent is on every tick.
  const axisUnit = unit && unit !== '%' ? unit : undefined;

  const plotTop = (axisUnit ? lineHeight : 0) + (capped ? lineHeight + 4 : lineHeight / 2);
  const plotHeight = PLOT_HEIGHT * size;
  const plotBottom = plotTop + plotHeight;
  const labelsTop = plotBottom + (capped && scale.min < 0 ? lineHeight + 4 : 0) + 8;
  const height = labelsTop + lineHeight;

  const y = (value: number) =>
    plotTop + ((scale.max - value) / (scale.max - scale.min)) * plotHeight;
  // Lines keep half a marker clear at both ends.
  const spacing = labels.length > 1 ? (inner - 12) / (labels.length - 1) : 0;
  const x = (index: number) => {
    if (kind === 'bar') return left + band * (index + 0.5);
    return labels.length > 1 ? left + 6 + spacing * index : left + inner / 2;
  };

  const texts = labels.map((label) => shorten(label, MAX_LABEL_WIDTH * size, measure));
  const placed = placeLabels(texts.map(measure), x, width);
  const zero = y(Math.min(Math.max(0, scale.min), scale.max));

  const indexAt = (evt: MouseEvent<SVGSVGElement>): number => {
    const at = evt.clientX - evt.currentTarget.getBoundingClientRect().left;
    const index =
      kind === 'bar' ? Math.floor((at - left) / band) : Math.round((at - x(0)) / (spacing || 1));
    return Math.max(0, Math.min(labels.length - 1, index));
  };

  const columns = () => {
    const thick = columnWidth(band, series.length);
    const group = thick * series.length + BAR_GAP * (series.length - 1);
    return series.map(({ values }, seriesIndex) => {
      const slot = seriesSlot(seriesIndex);
      return values.map((value, index) => {
        if (value === null) return null;
        const start = x(index) - group / 2 + seriesIndex * (thick + BAR_GAP);
        const middle = start + thick / 2;
        const end = y(value);
        return (
          // eslint-disable-next-line react/no-array-index-key
          <g key={`${seriesIndex}.${index}`}>
            {value !== 0 && (
              <path className={css.fill[slot]} d={columnPath(start, thick, zero, end)} />
            )}
            {capped && (
              <text
                className={css.svgValue}
                x={x(index)}
                y={value < 0 ? end + lineHeight - 2 : end - 5}
                textAnchor="middle"
              >
                {caps[index]}
              </text>
            )}
            {series.length > 1 && (
              <SeriesShape slot={slot} x={middle} y={value < 0 ? end + 7 : end - 7} r={3} />
            )}
          </g>
        );
      });
    });
  };

  const lines = () => {
    const every = Math.max(1, Math.ceil(MARKER_SPACING / (spacing || MARKER_SPACING)));
    return series.map(({ values }, seriesIndex) => {
      const slot = seriesSlot(seriesIndex);
      const segments = lineSegments(values);
      const last = segments.at(-1)?.at(-1);
      const alone = new Set(segments.filter((part) => part.length === 1).flat());
      return (
        // eslint-disable-next-line react/no-array-index-key
        <g key={seriesIndex}>
          {segments.map((part) => (
            <path
              key={part[0]}
              className={css.line[slot]}
              d={part
                .map((index, at) => `${at ? 'L' : 'M'}${x(index)} ${y(values[index]!)}`)
                .join('')}
            />
          ))}
          {values.map((value, index) => {
            // Markers of different lines take turns, so lines that run together both show.
            const marked =
              (index + seriesIndex) % every === 0 ||
              index === last ||
              index === shown ||
              alone.has(index);
            return value === null || !marked ? null : (
              <SeriesShape
                // eslint-disable-next-line react/no-array-index-key
                key={index}
                slot={slot}
                x={x(index)}
                y={y(value)}
                r={index === shown ? 5 : 4}
                ring
              />
            );
          })}
        </g>
      );
    });
  };

  return (
    // The numbers are in the table behind the button below; a keyboard reads them there.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <svg
      role="img"
      aria-labelledby={titleId}
      aria-describedby={summaryId}
      className={css.svg}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fontSize={fontSize}
      onPointerMove={(evt: PointerEvent<SVGSVGElement>) => {
        if (evt.pointerType === 'mouse') onHover(indexAt(evt));
      }}
      onPointerLeave={() => onHover(undefined)}
      onClick={(evt) => onChoose(indexAt(evt))}
    >
      {/* Takes the pointer between the marks too. */}
      <rect width={width} height={height} fill="transparent" />
      {axisUnit && (
        <text className={css.svgText} x={0} y={lineHeight - 4}>
          {axisUnit}
        </text>
      )}
      {scale.ticks.map((tick, index) => (
        <g key={tick}>
          <line className={css.grid} x1={left} x2={width} y1={y(tick)} y2={y(tick)} />
          <text
            className={css.svgText}
            x={left - 8}
            y={y(tick)}
            textAnchor="end"
            dominantBaseline="central"
          >
            {tickLabels[index]}
          </text>
        </g>
      ))}
      {shown !== undefined && kind === 'bar' && (
        <rect
          className={css.band}
          x={x(shown) - band / 2}
          y={0}
          width={band}
          height={height}
          rx={4}
        />
      )}
      {shown !== undefined && kind === 'line' && (
        <line className={css.axis} x1={x(shown)} x2={x(shown)} y1={plotTop} y2={plotBottom} />
      )}
      {kind === 'bar' ? columns() : lines()}
      {scale.min <= 0 && scale.max >= 0 && (
        <line className={css.axis} x1={left} x2={width} y1={zero} y2={zero} />
      )}
      {placed.map(({ index, center }) => (
        <text
          key={index}
          className={css.svgText}
          x={center}
          y={labelsTop + lineHeight - 4}
          textAnchor="middle"
        >
          {texts[index]}
        </text>
      ))}
    </svg>
  );
}

import React, { CSSProperties, KeyboardEvent, useEffect, useId, useRef } from 'react';
import classNames from 'classnames';
import { Scroll, Text } from 'folds';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useTranslation } from 'react-i18next';
import type { CsvTable } from './csv';
import { CsvCell, cellMatches } from './useCsvSearch';
import * as css from './CsvViewer.css';

const CHARACTER_PX = 9;
const CELL_PADDING_PX = 28;
const MIN_COLUMN_PX = 64;
// On a phone a column fits beside the first one, which stays in view.
const MAX_COLUMN_PX = { phone: 184, desktop: 320 };
const MAX_FIRST_COLUMN_PX = { phone: 132, desktop: 280 };
// 48 is the smallest target for a finger.
const ROW_PX = { phone: 48, desktop: 36 };
/** What a cell shows of a long value; the bar under the table has all of it. */
const CELL_CHARACTERS = 200;

type CsvGridProps = {
  table: CsvTable;
  label: string;
  phone: boolean;
  /** What the search looks for, to mark the cells that have it. */
  term: string;
  active?: CsvCell;
  onActive: (cell: CsvCell) => void;
};

/**
 * The table. Only the rows and columns in view are in the page; `aria-rowcount` and
 * `aria-colcount` tell the whole size. The first grid column holds the row numbers, which count
 * from the header, as spreadsheets do.
 */
export function CsvGrid({ table, label, phone, term, active, onActive }: CsvGridProps) {
  const { i18n } = useTranslation();
  const id = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { rows, columns, totalRows, totalColumns } = table;
  const size = phone ? 'phone' : 'desktop';
  const rowHeight = ROW_PX[size];

  const columnWidth = (index: number): number =>
    Math.min(
      index === 0 ? MAX_FIRST_COLUMN_PX[size] : MAX_COLUMN_PX[size],
      Math.max(MIN_COLUMN_PX, Math.ceil(columns[index].width * CHARACTER_PX) + CELL_PADDING_PX)
    );
  const numbersWidth = Math.max(
    44,
    Math.ceil(rows.length.toLocaleString(i18n.language).length * CHARACTER_PX) + 24
  );
  const pinnedWidth = numbersWidth + columnWidth(0);

  const rowVirtualizer = useVirtualizer({
    count: rows.length - 1,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    paddingStart: rowHeight,
    overscan: 8,
  });
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: columns.length - 1,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => columnWidth(index + 1),
    paddingStart: pinnedWidth,
    scrollPaddingStart: pinnedWidth,
    overscan: 2,
  });

  useEffect(() => {
    scrollRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!active) return;
    const scroll = scrollRef.current;
    if (scroll && active.row > 0) {
      // Measured here: the bar with the cell's text has just taken some of the height, and the
      // virtualizer learns that later.
      const top = (active.row - 1) * rowHeight;
      const bottom = (active.row + 1) * rowHeight - scroll.clientHeight;
      if (scroll.scrollTop > top) scroll.scrollTop = top;
      else if (scroll.scrollTop < bottom) scroll.scrollTop = bottom;
    }
    if (active.column > 0) columnVirtualizer.scrollToIndex(active.column - 1);
  }, [active, rowHeight, columnVirtualizer]);

  const handleKeyDown = (evt: KeyboardEvent) => {
    const page = Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? 0) / rowHeight) - 2);
    const lastRow = rows.length - 1;
    const lastColumn = columns.length - 1;
    const all = evt.ctrlKey || evt.metaKey;
    const from = active ?? { row: 0, column: 0 };
    const moves: Record<string, CsvCell> = {
      ArrowUp: { ...from, row: from.row - 1 },
      ArrowDown: { ...from, row: from.row + 1 },
      ArrowLeft: { ...from, column: from.column - 1 },
      ArrowRight: { ...from, column: from.column + 1 },
      PageUp: { ...from, row: from.row - page },
      PageDown: { ...from, row: from.row + page },
      Home: { row: all ? 0 : from.row, column: 0 },
      End: { row: all ? lastRow : from.row, column: lastColumn },
    };
    const to = moves[evt.key];
    if (!to || evt.altKey || evt.shiftKey) return;
    evt.preventDefault();
    onActive({
      row: Math.min(lastRow, Math.max(0, to.row)),
      column: Math.min(lastColumn, Math.max(0, to.column)),
    });
  };

  const rowItems = rowVirtualizer.getVirtualItems();
  const columnItems = columnVirtualizer.getVirtualItems();
  const cellId = (row: number, column: number) => `${id}-${row}-${column}`;
  const activeInPage =
    active &&
    (active.row === 0 || rowItems.some(({ index }) => index === active.row - 1)) &&
    (active.column === 0 || columnItems.some(({ index }) => index === active.column - 1));

  const renderCell = (row: number, column: number, style: CSSProperties) => {
    const value = rows[row][column] ?? '';
    const selected = active?.row === row && active.column === column;
    return (
      // The grid has the focus and handles the keys.
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div
        key={column}
        id={cellId(row, column)}
        role={row === 0 ? 'columnheader' : 'gridcell'}
        aria-colindex={column + 2}
        aria-selected={selected}
        className={classNames(
          css.Cell,
          columns[column].numeric && css.NumericCell,
          column === 0 && css.PinnedCell,
          cellMatches(value, term) && css.FoundCell,
          selected && css.ActiveCell
        )}
        style={style}
        onClick={() => onActive({ row, column })}
      >
        <Text as="span" size={row === 0 ? 'L400' : 'T300'} truncate dir="auto">
          {value.slice(0, CELL_CHARACTERS)}
        </Text>
      </div>
    );
  };

  const renderRow = (row: number, style: CSSProperties) => (
    <div
      key={row}
      role="row"
      aria-rowindex={row + 1}
      className={classNames(css.Row, row === 0 && css.HeaderRow)}
      style={{ height: rowHeight, ...style }}
    >
      <div
        role="rowheader"
        aria-colindex={1}
        className={css.NumberCell}
        style={{ width: numbersWidth }}
      >
        <Text as="span" size="T200">
          {(row + 1).toLocaleString(i18n.language)}
        </Text>
      </div>
      {renderCell(row, 0, { width: columnWidth(0), left: numbersWidth })}
      {columnItems.map(({ index, start, size: width }) =>
        renderCell(row, index + 1, { width, left: start })
      )}
    </div>
  );

  return (
    <div className={classNames(css.GridFrame, !active && css.GridFrameIdle)}>
      <Scroll
        ref={scrollRef}
        className={css.Grid}
        size="300"
        direction="Both"
        variant="Background"
        visibility="Hover"
        role="grid"
        aria-label={label}
        aria-readonly
        aria-rowcount={totalRows}
        aria-colcount={totalColumns + 1}
        aria-activedescendant={activeInPage ? cellId(active.row, active.column) : undefined}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <div
          role="rowgroup"
          style={{
            position: 'relative',
            width: columnVirtualizer.getTotalSize(),
            height: rowVirtualizer.getTotalSize(),
          }}
        >
          {renderRow(0, {})}
          {rowItems.map(({ index, start }) =>
            renderRow(index + 1, { position: 'absolute', top: start })
          )}
        </div>
      </Scroll>
    </div>
  );
}

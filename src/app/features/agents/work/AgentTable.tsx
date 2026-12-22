import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'folds';
import classNames from 'classnames';
import type { Cell, TableColumn, TableData } from './workData';
import { formatNumber } from './workFormat';
import { FigureHeader, ShowAll } from './FigureHeader';
import * as css from './work.css';

const FIRST_ROWS = 10;

type WorkTableProps = {
  table: TableData;
  titleId: string;
  phone?: boolean;
};

/** The table itself: it scrolls sideways inside the message, past its first column. */
export function WorkTable({ table, titleId, phone }: WorkTableProps) {
  const { t, i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const [scrolls, setScrolls] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { columns, rows } = table;
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  const name = { 'aria-labelledby': titleId };

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return undefined;
    const observer = new ResizeObserver(() => setScrolls(box.scrollWidth > box.clientWidth));
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const text = (cell: Cell, column: TableColumn) => {
    if (cell === null) return '';
    if (typeof cell === 'boolean') return t(cell ? 'Agents.work.yes' : 'Agents.work.no');
    return typeof cell === 'number' ? formatNumber(cell, i18n.language, column) : cell;
  };

  return (
    <>
      <div
        ref={scrollRef}
        className={css.scroll}
        // A keyboard scrolls it only when it can take the focus.
        {...(scrolls ? { tabIndex: 0, role: 'region', ...name } : {})}
      >
        <table className={classNames(css.table, scrolls && css.scrolls)} {...name}>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  // Two columns may have the same name.
                  // eslint-disable-next-line react/no-array-index-key
                  key={index}
                  scope="col"
                  className={column.numeric ? css.numeric : undefined}
                >
                  <div className={css.cell}>{column.label}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, rowIndex) => (
              // eslint-disable-next-line react/no-array-index-key
              <tr key={rowIndex}>
                {columns.map((column, index) => {
                  const className = column.numeric ? css.numeric : undefined;
                  const content = text(row[index], column);
                  return index === 0 ? (
                    <th key="name" scope="row" className={className}>
                      <div className={css.cell}>{content}</div>
                    </th>
                  ) : (
                    // eslint-disable-next-line react/no-array-index-key
                    <td key={index} className={className}>
                      <div className={css.cell}>{content}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <Text size="T200" className={css.muted}>
          {t('Agents.work.no_rows')}
        </Text>
      )}
      {rows.length > FIRST_ROWS && (
        <ShowAll all={all} total={rows.length} phone={phone} onClick={() => setAll(!all)} />
      )}
    </>
  );
}

type AgentTableProps = { table: TableData; phone?: boolean };

export function AgentTable({ table, phone }: AgentTableProps) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <div className={css.figure} data-work="table">
      <FigureHeader
        title={table.title ?? t('Agents.work.table')}
        titleId={titleId}
        table={table}
        phone={phone}
      />
      <WorkTable table={table} titleId={titleId} phone={phone} />
    </div>
  );
}

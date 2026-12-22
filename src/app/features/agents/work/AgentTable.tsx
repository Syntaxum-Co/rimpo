import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'folds';
import classNames from 'classnames';
import type { Cell, TableColumn, TableData } from './workData';
import { formatNumber } from './workFormat';
import { FigureActions, FigureButton } from './FigureActions';
import * as css from './work.css';

const FIRST_ROWS = 10;

type WorkTableProps = {
  table: TableData;
  /** The id of the title on the screen, when there is one. */
  titleId?: string;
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
  const name = titleId ? { 'aria-labelledby': titleId } : { 'aria-label': t('Agents.work.table') };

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
                  {column.label}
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
                      {content}
                    </th>
                  ) : (
                    // eslint-disable-next-line react/no-array-index-key
                    <td key={index} className={className}>
                      {content}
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
        <div className={css.actions}>
          <FigureButton phone={phone} expanded={all} onClick={() => setAll(!all)}>
            {all ? t('Agents.work.show_less') : t('Agents.work.show_all', { total: rows.length })}
          </FigureButton>
        </div>
      )}
    </>
  );
}

type AgentTableProps = { table: TableData; phone?: boolean };

export function AgentTable({ table, phone }: AgentTableProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const { title } = table;
  return (
    <div className={css.figure} data-work="table">
      {title && (
        <Text as="h4" size="T300" id={titleId} className={css.title}>
          {title}
        </Text>
      )}
      <WorkTable table={table} titleId={title ? titleId : undefined} phone={phone} />
      <FigureActions table={table} name={title ?? t('Agents.work.table')} phone={phone} />
    </div>
  );
}

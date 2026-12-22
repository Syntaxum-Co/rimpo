import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icon, IconButton, IconSrc, Spinner, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../../icons';
import { useSaveFile } from '../../../hooks/useSaveFile';
import { TouchTarget } from '../../../styles/TouchTarget.css';
import type { TableData } from './workData';
import { csvBlob } from './workFormat';
import * as css from './work.css';

type ToolProps = {
  phone?: boolean;
  busy?: boolean;
  icon: IconSrc;
  label: string;
  onClick: () => void;
};

function Tool({ phone, busy, icon, label, onClick }: ToolProps) {
  return (
    <IconButton
      type="button"
      variant="Surface"
      fill="None"
      radii="300"
      className={phone ? classNames(css.toolPhone, TouchTarget) : css.tool}
      aria-label={label}
      title={label}
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      {busy ? <Spinner size="100" variant="Secondary" /> : <Icon size="100" src={icon} />}
    </IconButton>
  );
}

type FigureHeaderProps = {
  title: string;
  titleId: string;
  /** What the file holds: always the numbers, also when a chart shows them. */
  table: TableData;
  phone?: boolean;
  /** For a chart: whether its numbers are shown as a table, and the switch between the two. */
  asTable?: boolean;
  onSwitch?: () => void;
};

/** The title of a table or a chart and what can be done with it. */
export function FigureHeader({
  title,
  titleId,
  table,
  phone,
  asTable,
  onSwitch,
}: FigureHeaderProps) {
  const { t, i18n } = useTranslation();
  const { save, saving, failed } = useSaveFile(
    useCallback(() => csvBlob(table, i18n.language), [table, i18n.language]),
    `${title}.csv`
  );

  return (
    <>
      <div className={css.header}>
        <Text as="h4" size="T300" id={titleId} className={css.headerTitle}>
          {title}
        </Text>
        <div className={classNames(css.tools, phone && css.toolsPhone)}>
          {onSwitch && (
            <Tool
              phone={phone}
              icon={asTable ? Icons.Chart : Icons.Table}
              label={t(asTable ? 'Agents.work.show_chart' : 'Agents.work.show_table')}
              onClick={onSwitch}
            />
          )}
          {table.rows.length > 0 && (
            <Tool
              phone={phone}
              busy={saving}
              icon={Icons.Download}
              label={t('Agents.work.save_csv')}
              onClick={save}
            />
          )}
        </div>
      </div>
      {failed && (
        <Text size="T200" className={css.error} role="alert">
          {t('Agents.work.save_failed')}
        </Text>
      )}
    </>
  );
}

type ShowAllProps = { all: boolean; total: number; phone?: boolean; onClick: () => void };

/** Under a long table or list of bars: the rest of it. */
export function ShowAll({ all, total, phone, onClick }: ShowAllProps) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      size={phone ? '400' : '300'}
      radii="Pill"
      variant="Secondary"
      fill="Soft"
      className={phone ? classNames(css.morePhone, TouchTarget) : css.more}
      aria-expanded={all}
      onClick={onClick}
    >
      <Text as="span" size="B300">
        {all ? t('Agents.work.show_less') : t('Agents.work.show_all', { total })}
      </Text>
    </Button>
  );
}

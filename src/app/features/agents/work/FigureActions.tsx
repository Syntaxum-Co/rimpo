import React, { ReactNode, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icon, Spinner, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../../icons';
import { useSaveFile } from '../../../hooks/useSaveFile';
import { TouchTarget } from '../../../styles/TouchTarget.css';
import type { TableData } from './workData';
import { csvBlob } from './workFormat';
import * as css from './work.css';

type FigureButtonProps = {
  phone?: boolean;
  busy?: boolean;
  expanded?: boolean;
  before?: ReactNode;
  onClick: () => void;
  children: string;
};

export function FigureButton({
  phone,
  busy,
  expanded,
  before,
  onClick,
  children,
}: FigureButtonProps) {
  return (
    <Button
      type="button"
      size={phone ? '400' : '300'}
      radii="Pill"
      variant="Secondary"
      fill="Soft"
      className={classNames(phone && [css.phoneAction, TouchTarget])}
      aria-disabled={busy || undefined}
      aria-expanded={expanded}
      before={busy ? <Spinner size="100" variant="Secondary" /> : before}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      <Text as="span" size="B300">
        {children}
      </Text>
    </Button>
  );
}

type FigureActionsProps = {
  /** What the file holds: always the numbers, also when a chart shows them. */
  table: TableData;
  name: string;
  phone?: boolean;
  children?: ReactNode;
};

/** The buttons under a table or a chart; the last one saves its numbers as a CSV file. */
export function FigureActions({ table, name, phone, children }: FigureActionsProps) {
  const { t, i18n } = useTranslation();
  const { save, saving, failed } = useSaveFile(
    useCallback(() => csvBlob(table, i18n.language), [table, i18n.language]),
    `${name}.csv`
  );

  return (
    <>
      <div className={css.actions}>
        {children}
        <FigureButton
          phone={phone}
          busy={saving}
          before={<Icon size="50" src={Icons.Download} aria-hidden />}
          onClick={save}
        >
          {t('Agents.work.save_csv')}
        </FigureButton>
      </div>
      {failed && (
        <Text size="T200" className={css.error} role="alert">
          {t('Agents.work.save_failed')}
        </Text>
      )}
    </>
  );
}

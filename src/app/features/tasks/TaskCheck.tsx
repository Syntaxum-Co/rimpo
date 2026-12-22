import React from 'react';
import { Icon } from 'folds';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import * as css from './TaskCheck.css';

type TaskCheckProps = {
  title: string;
  done: boolean;
  /** Without it, the mark only shows whether the task is done. */
  onToggle?: () => void;
  disabled?: boolean;
};

/** Marks a task as done, or opens it again. */
export function TaskCheck({ title, done, onToggle, disabled }: TaskCheckProps) {
  const { t } = useTranslation();
  const circle = (
    <span
      className={classNames(
        css.Circle,
        done && css.CircleDone,
        !done && !onToggle && css.CircleFixed
      )}
    >
      {done && <Icon size="50" src={Icons.Check} filled />}
    </span>
  );
  if (!onToggle) {
    return (
      <span
        className={css.Check}
        role="img"
        aria-label={done ? t('Tasks.done') : t('Tasks.open')}
        style={{ cursor: 'default' }}
      >
        {circle}
      </span>
    );
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={t('Tasks.done_name', { title })}
      className={css.Check}
      disabled={disabled}
      onClick={onToggle}
    >
      {circle}
    </button>
  );
}

import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import * as css from './styles.css';

const withoutScheme = (value: string) => value.replace(/^https?:\/\//i, '');

type ServerBlockProps = {
  serverName: string;
  baseUrl?: string;
  /** Smaller variant for the top of the forms, with a "Change" link. */
  compact?: boolean;
  onChange?: () => void;
};

export function ServerBlock({ serverName, baseUrl, compact, onChange }: ServerBlockProps) {
  const { t } = useTranslation();
  const name = withoutScheme(serverName);
  const address = baseUrl ? withoutScheme(baseUrl) : undefined;

  return (
    <div className={css.ServerBlock}>
      <span
        className={classNames(css.ServerInitial, compact && css.ServerInitialCompact)}
        aria-hidden
      >
        {name.charAt(0)}
      </span>
      <div style={{ minWidth: 0, flexGrow: 1 }}>
        <div className={css.ServerName}>{name}</div>
        {!compact && address && address !== name && (
          <div className={css.ServerAddress}>{address}</div>
        )}
      </div>
      {compact && onChange && (
        <button
          type="button"
          className={css.InlineLink}
          style={{ fontSize: 12 }}
          onClick={onChange}
          aria-label={t('Auth.change_server_label', { server: name })}
        >
          {t('Auth.change')}
        </button>
      )}
    </div>
  );
}

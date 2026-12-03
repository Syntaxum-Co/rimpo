import React from 'react';
import { useTranslation } from 'react-i18next';
import * as css from './styles.css';
import { clientVersion } from '../../clientVersion';

export const RIMPO_REPOSITORY_URL = 'https://github.com/Syntaxum-Co/rimpo';

export function AuthFooter() {
  const { t } = useTranslation();
  return (
    <footer className={css.AuthFooter}>
      <span>Rimpo {clientVersion}</span>
      <span aria-hidden>·</span>
      <a href={RIMPO_REPOSITORY_URL} target="_blank" rel="noreferrer noopener">
        {t('Auth.footer.about')}
      </a>
      <span aria-hidden>·</span>
      <a href="https://matrix.org" target="_blank" rel="noreferrer noopener">
        {t('Auth.footer.built_on_matrix')}
      </a>
    </footer>
  );
}

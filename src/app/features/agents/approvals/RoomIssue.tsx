import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import type { IssueResult } from './issueResult';
import * as css from './Approvals.css';

const LOOK = {
  created: { icon: Icons.Check, color: css.approved, title: 'Agents.outside.created' },
  failed: { icon: Icons.Cross, color: css.failed, title: 'Agents.outside.failed' },
  unknown: { icon: Icons.Warning, color: css.unsure, title: 'Agents.outside.unknown' },
};

/** What became of an issue an administrator approved, with where to find it. */
export function RoomIssue({ result }: { result: IssueResult }) {
  const { t } = useTranslation();
  const { icon, color, title } = LOOK[result.status];
  return (
    <div className={classNames(css.card, css.inRoom, css.notice)} data-issue-result={result.status}>
      <Icon className={classNames(css.noticeIcon, color)} size="100" src={icon} />
      <div>
        <p className={css.ask}>{t(title)}</p>
        {result.status === 'unknown' && (
          <p className={css.quiet}>{t('Agents.outside.unknown_hint')}</p>
        )}
        {result.status === 'failed' && result.reason && (
          <p className={css.quiet}>{result.reason}</p>
        )}
        <a className={css.link} href={result.url} target="_blank" rel="noreferrer noopener">
          {result.repository}
          {result.status === 'created' && `#${result.number}`}
        </a>
      </div>
    </div>
  );
}

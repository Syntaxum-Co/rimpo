import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, IconSrc, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { TouchTarget } from '../../styles/TouchTarget.css';
import type { WorkKind, WorkNotice, WorkState } from './workNotices';
import * as css from './WorkNoticeCard.css';

const LABELS_SHOWN = 4;

const KINDS: Record<WorkKind, { icon: IconSrc; label: string }> = {
  pull_request: { icon: Icons.PullRequest, label: 'WorkNotices.kind.pull_request' },
  merge_request: { icon: Icons.PullRequest, label: 'WorkNotices.kind.merge_request' },
  issue: { icon: Icons.CircleDot, label: 'WorkNotices.kind.issue' },
  build: { icon: Icons.Progress, label: 'WorkNotices.kind.build' },
  release: { icon: Icons.Tag, label: 'WorkNotices.kind.release' },
  push: { icon: Icons.Commit, label: 'WorkNotices.kind.push' },
  comment: { icon: Icons.Message, label: 'WorkNotices.kind.comment' },
};

const STATE_LABELS: Record<WorkState, string> = {
  open: 'WorkNotices.state.open',
  draft: 'WorkNotices.state.draft',
  merged: 'WorkNotices.state.merged',
  closed: 'WorkNotices.state.closed',
  published: 'WorkNotices.state.published',
  running: 'WorkNotices.state.running',
  passed: 'WorkNotices.state.passed',
  failed: 'WorkNotices.state.failed',
  canceled: 'WorkNotices.state.canceled',
};

const STATE_LOOKS: Record<WorkState, { icon: IconSrc; tone: keyof typeof css.icon }> = {
  open: { icon: Icons.CircleDot, tone: 'good' },
  draft: { icon: Icons.PullRequestDraft, tone: 'neutral' },
  merged: { icon: Icons.Merge, tone: 'done' },
  closed: { icon: Icons.CircleCheck, tone: 'neutral' },
  published: { icon: Icons.Tag, tone: 'done' },
  running: { icon: Icons.Progress, tone: 'active' },
  passed: { icon: Icons.CircleCheck, tone: 'good' },
  failed: { icon: Icons.CircleCross, tone: 'bad' },
  canceled: { icon: Icons.CircleSlash, tone: 'neutral' },
};

const lookOf = ({ kind, state }: WorkNotice): typeof STATE_LOOKS[WorkState] => {
  if (!state) return { icon: KINDS[kind].icon, tone: 'neutral' };
  if (kind === 'pull_request' || kind === 'merge_request') {
    // A pull request closed without merging is not "done", as a closed issue is.
    if (state === 'closed') return { icon: Icons.PullRequestClosed, tone: 'bad' };
    if (state === 'open') return { icon: Icons.PullRequest, tone: 'good' };
  }
  if (kind === 'release') return { ...STATE_LOOKS[state], icon: Icons.Tag };
  return STATE_LOOKS[state];
};

type WorkNoticeCardProps = {
  notice: WorkNotice;
  /** The message's text, when it stays above the card because it says what happened. */
  text?: string;
};

/** A pull request, issue, build, release, push or design comment that a trusted bridge posted. */
export function WorkNoticeCard({ notice, text }: WorkNoticeCardProps) {
  const { t, i18n } = useTranslation();
  const kind = t(KINDS[notice.kind].label);
  const look = lookOf(notice);
  const place = [notice.source, notice.number].filter(Boolean).join(' ');
  const hidden = notice.labels.length - LABELS_SHOWN;
  const number = new Intl.NumberFormat(i18n.language);
  // Not said twice: a title that the text above has is left out.
  const title = notice.title && !text?.includes(notice.title) ? notice.title : undefined;
  const facts = [
    place,
    notice.actor && t('WorkNotices.by', { name: notice.actor }),
    notice.branch && t('WorkNotices.branch', { name: notice.branch }),
    notice.commits !== undefined && t('WorkNotices.commits', { count: notice.commits }),
    notice.lines && (
      <span
        role="img"
        aria-label={t('WorkNotices.lines', {
          added: number.format(notice.lines.added),
          removed: number.format(notice.lines.removed),
        })}
      >
        +{number.format(notice.lines.added)} −{number.format(notice.lines.removed)}
      </span>
    ),
  ].filter(Boolean);
  const short = !title && facts.length === 1;
  return (
    <div
      className={classNames(css.card, text !== undefined && css.below)}
      role="group"
      aria-label={`${kind}: ${place}`}
      data-work-notice={notice.kind}
    >
      <Text as="p" size="T200" className={css.line}>
        <span className={css.status}>
          <Icon className={css.icon[look.tone]} size="100" src={look.icon} aria-hidden />
          {notice.state ? t(STATE_LABELS[notice.state]) : kind}
        </span>
        {notice.state && <span className={css.muted}> · {kind}</span>}
        {short && <span className={css.muted}> · {place}</span>}
      </Text>
      {title && (
        <Text as="p" size="T300" className={css.title} dir="auto">
          {title}
        </Text>
      )}
      {!short && (
        <Text as="p" size="T200" className={classNames(css.line, css.muted)}>
          {facts.map((fact, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <React.Fragment key={index}>
              {index > 0 && ' · '}
              <bdi className={css.fact}>{fact}</bdi>
            </React.Fragment>
          ))}
        </Text>
      )}
      {notice.labels.length > 0 && (
        <Text as="div" size="T200" className={css.labels}>
          {notice.labels.slice(0, LABELS_SHOWN).map((label, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <bdi key={index} className={css.label}>
              {label}
            </bdi>
          ))}
          {hidden > 0 && <span>+{number.format(hidden)}</span>}
        </Text>
      )}
      <Text
        as="a"
        size="T200"
        className={classNames(css.open, TouchTarget)}
        href={notice.url}
        target="_blank"
        rel="noreferrer noopener"
      >
        {t('WorkNotices.open', { host: new URL(notice.url).host })}
        <Icon size="50" src={Icons.External} aria-hidden />
      </Text>
    </div>
  );
}

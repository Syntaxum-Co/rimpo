import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, IconSrc, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { TouchTarget } from '../../styles/TouchTarget.css';
import type { EventNotice, EventStatus } from './eventNotice';
import * as css from './WorkNoticeCard.css';

const STATUS_LOOKS: Record<
  EventStatus,
  { icon: IconSrc; tone: keyof typeof css.icon; label: string }
> = {
  done: { icon: Icons.CircleCheck, tone: 'good', label: 'WorkNotices.event.done' },
  attention: { icon: Icons.Warning, tone: 'active', label: 'WorkNotices.event.attention' },
  failed: { icon: Icons.CircleCross, tone: 'bad', label: 'WorkNotices.event.failed' },
  waiting: { icon: Icons.RecentClock, tone: 'neutral', label: 'WorkNotices.event.waiting' },
};

/** What an outside service reported through the Agent Gateway, in the look of a work notice. */
export function EventNoticeCard({ notice }: { notice: EventNotice }) {
  const { t, i18n } = useTranslation();
  const look = notice.status && STATUS_LOOKS[notice.status];
  return (
    <div className={css.card} role="group" aria-label={notice.source} data-event-notice>
      <Text as="p" size="T200" className={css.line}>
        {look ? (
          <>
            <span className={css.status}>
              <Icon className={css.icon[look.tone]} size="100" src={look.icon} aria-hidden />
              {t(look.label)}
            </span>
            <span className={css.muted}>
              {' · '}
              <bdi>{notice.source}</bdi>
            </span>
          </>
        ) : (
          <span className={css.status}>
            <Icon className={css.icon.neutral} size="100" src={Icons.Bell} aria-hidden />
            <bdi>{notice.source}</bdi>
          </span>
        )}
      </Text>
      <Text as="p" size="T300" className={classNames(css.line, css.eventTitle)} dir="auto">
        {notice.title}
      </Text>
      {notice.facts.length > 0 && (
        <Text as="dl" size="T200" className={css.facts}>
          {notice.facts.map(({ label, value }, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <React.Fragment key={index}>
              <dt className={css.muted} dir="auto">
                {label}
              </dt>
              <dd className={css.factValue} dir="auto">
                {value}
              </dd>
            </React.Fragment>
          ))}
        </Text>
      )}
      {notice.time !== undefined && (
        <Text as="p" size="T200" className={css.muted}>
          <time dateTime={new Date(notice.time).toISOString()}>
            {new Date(notice.time).toLocaleString(i18n.language, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </time>
        </Text>
      )}
      {notice.link && (
        <Text
          as="a"
          size="T200"
          className={classNames(css.open, TouchTarget)}
          href={notice.link}
          target="_blank"
          rel="noreferrer noopener"
        >
          {t('WorkNotices.open', { host: new URL(notice.link).host })}
          <Icon size="50" src={Icons.External} aria-hidden />
        </Text>
      )}
    </div>
  );
}

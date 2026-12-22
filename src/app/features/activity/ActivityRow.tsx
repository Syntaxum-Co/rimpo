import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Avatar, Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { UserAvatar } from '../../components/user-avatar';
import { formatConversationTime } from '../../pages/client/phone/data/conversations';
import * as css from './activity.css';

type RowContentProps = {
  /** Left out when the message, and so its author, is gone. */
  avatar?: { userId: string; src?: string };
  contextIcon: IconSrc;
  /** What happened and where, before who: "Mention in general". */
  context: string;
  ts?: number;
  /** Said in place of `ts`: a time still to come. */
  when?: string;
  now: number;
  person: string;
  agent?: boolean;
  /** At most two lines. */
  text: ReactNode;
  unread?: boolean;
  /** It waits on you: the mark is coral rather than mint. */
  attention?: boolean;
};

/** The shape every row shares: a quiet line of context, the person, then what they said. */
export function RowContent({
  avatar,
  contextIcon,
  context,
  ts,
  when,
  now,
  person,
  agent,
  text,
  unread,
  attention,
}: RowContentProps) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <span className={css.context}>
        <span className={css.contextIcon} aria-hidden>
          <Icon src={contextIcon} size="Inherit" />
        </span>
        <span className={css.contextText}>{context}</span>
        {when && <span className={css.when}>{when}</span>}
        {!when && ts !== undefined && (
          <time className={css.time} dateTime={new Date(ts).toISOString()}>
            {formatConversationTime(ts, now, i18n.language, t('Phone.conversations.yesterday'))}
          </time>
        )}
      </span>
      <Avatar aria-hidden className={classNames(css.avatar, !avatar && css.noAvatar)}>
        {avatar ? (
          <UserAvatar userId={avatar.userId} src={avatar.src} alt={person} />
        ) : (
          <Icon src={Icons.Message} size="200" />
        )}
      </Avatar>
      <span className={css.body}>
        <span className={css.personLine}>
          <span className={classNames(css.person, unread && css.personUnread)}>{person}</span>
          {agent && <span className={css.agent}>{t('Pages.activity.agent')}</span>}
          {unread && (
            <span
              data-unread
              className={classNames(css.dot, attention && css.dotAttention)}
              role="img"
              aria-label={t('Phone.activity.unread')}
            />
          )}
        </span>
        <span className={classNames(css.text, unread && css.textUnread)}>{text}</span>
      </span>
    </>
  );
}

type ActivityRowProps = RowContentProps & {
  selected?: boolean;
  onOpen: () => void;
  /** A button of its own beside the row's, so it is not part of the row's name. */
  action?: ReactNode;
  /** Buttons under the row's text. */
  answer?: ReactNode;
};

/** A row that opens a message, with an optional way to settle it without opening. */
export function ActivityRow({ selected, onOpen, action, answer, ...content }: ActivityRowProps) {
  return (
    <div className={css.row}>
      <button
        type="button"
        className={classNames(css.rowMain, action && css.rowWithAction)}
        data-activity-row
        aria-current={selected || undefined}
        onClick={onOpen}
      >
        <RowContent {...content} />
      </button>
      {action}
      {answer}
    </div>
  );
}

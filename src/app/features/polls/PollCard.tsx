import React, { useId, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button, Icon, Spinner, Text } from 'folds';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { MessageEditedContent, MessageTextBody } from '../../components/message';
import { useNameList } from '../../hooks/useNameList';
import { BottomSheet, ConfirmSheet } from '../../pages/client/phone/chrome';
import { visuallyHidden } from '../../pages/client/phone/chrome/chrome.css';
import { haptic } from '../../plugins/android/ui';
import { Poll, PollOption, pollText, readPoll } from './pollContent';
import { sharePercent } from './pollTally';
import { usePoll } from './usePoll';
import { PollDialog } from './PollDialog';
import { PollVoters } from './PollVoters';
import * as css from './Poll.css';

type PollCardProps = {
  room: Room;
  mEvent: MatrixEvent;
  /** The start event's content, after its edits. */
  content: Record<string, unknown>;
  edited?: boolean;
  phone?: boolean;
};

function PollView({
  room,
  mEvent,
  poll,
  edited,
  phone,
}: Omit<PollCardProps, 'content'> & { poll: Poll }) {
  const { t } = useTranslation();
  const questionId = useId();
  const listNames = useNameList();
  const { status, tally, showResults, canVote, canEnd, ...votes } = usePoll(room, mEvent, poll);
  const [open, setOpen] = useState<'voters' | 'end'>();
  const [ending, setEnding] = useState(false);
  const [endFailed, setEndFailed] = useState(false);
  const { ended, winners, total, mine } = tally;
  const several = poll.maxSelections > 1;

  const kind = () => {
    if (ended) return t('Polls.ended');
    if (!several) return t('Polls.choose_one');
    return poll.maxSelections === poll.options.length
      ? t('Polls.choose_many')
      : t('Polls.choose_up_to', { max: poll.maxSelections });
  };

  const close = () => {
    if (ending) return;
    setOpen(undefined);
    setEndFailed(false);
  };

  /** What clients without polls show. Nothing about the result unless every vote was read. */
  const summary = () => {
    if (votes.incomplete) return t('Polls.summary');
    const texts = poll.options.filter(({ id }) => winners.includes(id)).map(({ text }) => text);
    if (texts.length === 0) return t('Polls.summary_none');
    if (texts.length === 1) return t('Polls.summary_winner', { option: texts[0] });
    return t('Polls.summary_tie', { options: listNames(texts, texts.length) });
  };

  const handleEnd = async () => {
    if (ending) return;
    setEnding(true);
    setEndFailed(false);
    try {
      await votes.end(summary());
      if (phone) haptic('confirm');
      setOpen(undefined);
    } catch {
      setEndFailed(true);
    } finally {
      setEnding(false);
    }
  };

  const renderOption = ({ id, text }: PollOption) => {
    const picked = mine.includes(id);
    const count = tally.voters.get(id)?.length ?? 0;
    const percent = sharePercent(count, total);
    const won = ended && winners.includes(id);
    const className = classNames(css.option, phone && css.optionPhone);
    const content = (
      <>
        <span
          className={classNames(
            css.mark,
            several && css.markSquare,
            ended && css.markClosed,
            picked && css.markOn
          )}
          aria-hidden
        >
          <Icon src={Icons.Check} size="50" />
        </span>
        <span className={css.optionBody}>
          <span className={css.optionLine}>
            <span className={classNames(css.optionText, (picked || won) && css.strong)}>
              {text}
            </span>
            {showResults && (
              <span className={css.count}>
                <span aria-hidden>{`${count} · ${percent}%`}</span>
                <span className={visuallyHidden}>
                  {`, ${t('Polls.votes', { count })}, ${percent}%`}
                </span>
              </span>
            )}
          </span>
          {showResults && (
            <span className={css.bar} aria-hidden>
              <span
                className={classNames(css.barFill, ended && !won && css.barLost)}
                style={{ width: `${percent}%` }}
              />
            </span>
          )}
          {won && (
            <span className={css.winner}>
              <Icon src={Icons.Trophy} size="50" aria-hidden />
              {t(winners.length > 1 ? 'Polls.tied' : 'Polls.winner')}
            </span>
          )}
          {picked && !canVote && <span className={visuallyHidden}>{t('Polls.your_vote')}</span>}
        </span>
      </>
    );
    return (
      <li key={id} data-poll-option={id}>
        {canVote ? (
          <button
            type="button"
            className={className}
            aria-pressed={picked}
            onClick={() => {
              if (phone) haptic('tick');
              votes.pick(id);
            }}
          >
            {content}
          </button>
        ) : (
          <div className={className}>{content}</div>
        )}
      </li>
    );
  };

  const buttonClass = classNames(css.textButton, phone && css.textButtonPhone);

  const renderTotal = () => {
    if (status === 'loading') return <span className={css.note}>{t('Polls.loading')}</span>;
    if (status === 'failed') {
      return (
        <>
          <span className={css.problem}>{t('Polls.load_failed')}</span>
          <button type="button" className={buttonClass} onClick={votes.reload}>
            {t('Polls.try_again')}
          </button>
        </>
      );
    }
    if (!showResults) return <span className={css.note}>{t('Polls.hidden_note')}</span>;
    if (total === 0) {
      return <span className={css.note}>{t(ended ? 'Polls.no_one_voted' : 'Polls.no_votes')}</span>;
    }
    return (
      <button
        type="button"
        className={buttonClass}
        aria-haspopup="dialog"
        onClick={() => setOpen('voters')}
      >
        {t('Polls.people', { count: total })}
      </button>
    );
  };

  const voters = <PollVoters room={room} poll={poll} tally={tally} phone={phone} />;
  // The results can go away while the list is open: the end event may be removed.
  const showVoters = open === 'voters' && showResults;

  return (
    <>
      <div
        className={css.card}
        role="group"
        aria-labelledby={questionId}
        aria-busy={status === 'loading' || undefined}
        data-poll={ended ? 'ended' : 'open'}
      >
        <p className={css.kind}>
          <Icon src={Icons.Chart} size="50" style={{ marginTop: 1 }} aria-hidden />
          <span>{ended ? kind() : `${t('Polls.name')} · ${kind()}`}</span>
        </p>
        <p className={css.question} id={questionId} dir="auto">
          {poll.question}
          {edited && <MessageEditedContent />}
        </p>
        <ul className={css.options}>{poll.options.map(renderOption)}</ul>
        {votes.voteFailed && (
          <p className={css.problem} role="alert">
            {t('Polls.vote_failed')}
          </p>
        )}
        {showResults && votes.incomplete && <p className={css.note}>{t('Polls.incomplete')}</p>}
        <div className={css.footer}>
          {renderTotal()}
          {canEnd && (
            <button
              type="button"
              className={buttonClass}
              aria-haspopup="dialog"
              onClick={() => setOpen('end')}
            >
              {t('Polls.end')}
            </button>
          )}
        </div>
      </div>
      {/* Events of a sheet or dialog reach the message through React: a press in it is not one on the message. */}
      <div
        role="presentation"
        onPointerDown={(evt) => evt.stopPropagation()}
        onContextMenu={(evt) => evt.stopPropagation()}
      >
        {phone ? (
          <>
            <BottomSheet open={showVoters} onClose={close} title={t('Polls.who_voted')}>
              {voters}
            </BottomSheet>
            <ConfirmSheet
              open={open === 'end'}
              title={t('Polls.end_title')}
              text={t('Polls.end_text')}
              error={endFailed ? t('Polls.end_failed') : undefined}
              action={t('Polls.end')}
              busyAction={t('Polls.ending')}
              busy={ending}
              onConfirm={handleEnd}
              onClose={close}
            />
          </>
        ) : (
          <>
            {showVoters && (
              <PollDialog title={t('Polls.who_voted')} onClose={close}>
                {voters}
              </PollDialog>
            )}
            {open === 'end' && (
              <PollDialog
                title={t('Polls.end_title')}
                onClose={close}
                actions={
                  <>
                    <Button variant="Primary" fill="None" radii="300" onClick={close}>
                      <Text size="B400">{t('Polls.cancel')}</Text>
                    </Button>
                    <Button
                      variant="Primary"
                      radii="300"
                      aria-disabled={ending || undefined}
                      before={
                        ending ? <Spinner variant="Primary" fill="Solid" size="200" /> : undefined
                      }
                      onClick={handleEnd}
                    >
                      <Text size="B400">{t(ending ? 'Polls.ending' : 'Polls.end')}</Text>
                    </Button>
                  </>
                }
              >
                <div style={{ padding: '0 1rem' }}>
                  <Text>{t('Polls.end_text')}</Text>
                  {endFailed && (
                    <p className={css.problem} role="alert">
                      {t('Polls.end_failed')}
                    </p>
                  )}
                </div>
              </PollDialog>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** A poll in the conversation. One that breaks the rules shows as its text. */
export function PollCard({ content, ...props }: PollCardProps) {
  const { t } = useTranslation();
  const poll = useMemo(() => readPoll(content), [content]);
  if (!poll) {
    return (
      <MessageTextBody preWrap data-poll="text">
        {pollText(content) ?? t('Polls.unreadable')}
        {props.edited && <MessageEditedContent />}
      </MessageTextBody>
    );
  }
  return <PollView {...props} poll={poll} />;
}

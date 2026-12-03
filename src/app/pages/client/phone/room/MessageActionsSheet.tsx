import React, { useEffect, useMemo, useState } from 'react';
import { MatrixEvent, MsgType } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useRecentEmoji } from '../../../../hooks/useRecentEmoji';
import { useRoomPinnedEvents } from '../../../../hooks/useRoomPinnedEvents';
import { canEditEvent, getEditedEvent, trimReplyFromBody } from '../../../../utils/room';
import { copyToClipboard } from '../../../../utils/dom';
import { haptic } from '../../../../plugins/android/ui';
import { StateEvent } from '../../../../../types/matrix/room';
import type { PhoneMessageActionsProps } from '../../../../features/room/RoomTimeline';
import { BottomSheet } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';
import * as listCss from '../conversations/conversations.css';
import * as css from './room.css';

const QUICK_REACTION_COUNT = 6;
// Offered until the account has recent emoji of its own.
const DEFAULT_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '✅'];

type Confirm = 'delete' | 'report';

const TEXT_TYPES: string[] = [MsgType.Text, MsgType.Notice, MsgType.Emote];

/**
 * The text a message shows, after edits and without the reply fallback. Only text messages
 * have one: media bodies are file names, and failed decryptions carry an error string.
 */
const messageText = (mEvent: MatrixEvent, edited?: MatrixEvent): string | undefined => {
  if (mEvent.isRedacted() || mEvent.isDecryptionFailure()) return undefined;
  const content = edited?.getContent()['m.new_content'] ?? mEvent.getContent();
  if (!TEXT_TYPES.includes(content.msgtype) || typeof content.body !== 'string') return undefined;
  return trimReplyFromBody(content.body);
};

function QuickReactions({ onReact }: { onReact: (key: string) => void }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const recent = useRecentEmoji(mx, QUICK_REACTION_COUNT);
  const keys = useMemo(() => {
    const list = recent.map((emoji) => emoji.unicode);
    DEFAULT_REACTIONS.forEach((key) => {
      if (list.length < QUICK_REACTION_COUNT && !list.includes(key)) list.push(key);
    });
    return list;
  }, [recent]);
  return (
    <div className={css.quickReactions} role="group" aria-label={t('Phone.message.reactions')}>
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          className={css.quickReaction}
          aria-label={t('Phone.message.react_with', { emoji: key })}
          onClick={() => onReact(key)}
        >
          {key}
        </button>
      ))}
    </div>
  );
}

/**
 * Long-press actions on a message: quick reactions, Reply, Copy, Edit, Pin, Delete and Report.
 * The timeline owns the actions (reply draft, inline editor, reactions); this is their phone face.
 */
export function MessageActionsSheet({
  room,
  mEvent: openEvent,
  onClose,
  canRedact,
  canDeleteOwn,
  canSendReaction,
  canPinEvent,
  onReply,
  onReplyInThread,
  onEdit,
  onReactionToggle,
}: PhoneMessageActionsProps) {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const pinnedEvents = useRoomPinnedEvents(room);
  const [confirm, setConfirm] = useState<Confirm>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Keeps the rows while the sheet slides out after `mEvent` is cleared.
  const [shownEvent, setShownEvent] = useState(openEvent);

  useEffect(() => {
    if (!openEvent) return;
    setShownEvent(openEvent);
    setConfirm(undefined);
    setBusy(false);
    setError(undefined);
  }, [openEvent]);

  const mEvent = openEvent ?? shownEvent;
  const id = mEvent?.getId();
  if (!mEvent || !id) return null;

  const own = mEvent.getSender() === mx.getUserId();
  const redacted = mEvent.isRedacted();
  const canDelete = !redacted && (canRedact || (canDeleteOwn && own));
  const pinned = pinnedEvents.includes(id);
  // A thread root can be answered in its thread; a reply inside a thread cannot start another.
  const inThread = mEvent.threadRootId !== undefined && mEvent.threadRootId !== id;
  const edited = getEditedEvent(id, mEvent, room.getUnfilteredTimelineSet());
  const text = messageText(mEvent, edited);

  const act = (action: () => void) => {
    action();
    onClose();
  };

  const run = async (action: () => Promise<unknown>, failure: string) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onClose();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const handlePin = () => {
    haptic('tick');
    const next = pinnedEvents.filter((pinnedId) => pinnedId !== id);
    if (!pinned) next.push(id);
    run(
      () => mx.sendStateEvent(room.roomId, StateEvent.RoomPinnedEvents as any, { pinned: next }),
      t('Phone.message.error_pin')
    );
  };

  const confirmText: Record<Confirm, string> = {
    delete: t('Phone.message.delete_confirm'),
    report: t('Phone.message.report_confirm'),
  };

  const handleConfirm = () => {
    if (confirm === 'delete') {
      haptic('confirm');
      run(() => mx.redactEvent(room.roomId, id), t('Phone.message.error_delete'));
    }
    if (confirm === 'report') {
      run(
        () => mx.reportEvent(room.roomId, id, -50, 'Reported from the phone app'),
        t('Phone.message.error_report')
      );
    }
  };

  return (
    <BottomSheet open={!!openEvent} onClose={onClose} label={t('Phone.message.title')}>
      {confirm ? (
        <div className={listCss.confirm}>
          <span>{confirmText[confirm]}</span>
          {error && (
            <span className={listCss.error} role="alert">
              {error}
            </span>
          )}
          <div className={listCss.confirmActions}>
            <button
              type="button"
              className={listCss.flatButton}
              onClick={() => setConfirm(undefined)}
            >
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={listCss.criticalButton}
              aria-disabled={busy}
              onClick={handleConfirm}
            >
              {confirm === 'delete' ? t('Phone.message.delete') : t('Phone.message.report')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {canSendReaction && !redacted && (
            <QuickReactions
              onReact={(key) => {
                haptic('tick');
                act(() => onReactionToggle(id, key));
              }}
            />
          )}
          {text && <div className={css.preview}>{text}</div>}
          {!redacted && (
            <ActionRow
              icon={Icons.ReplyArrow}
              label={t('Phone.message.reply')}
              onClick={() => act(() => onReply(id))}
            />
          )}
          {onReplyInThread && !redacted && !inThread && (
            <ActionRow
              icon={Icons.ThreadPlus}
              label={t('Phone.message.reply_thread')}
              onClick={() => act(() => onReplyInThread(id))}
            />
          )}
          {text && (
            <ActionRow
              icon={Icons.Copy}
              label={t('Phone.message.copy')}
              onClick={() => act(() => copyToClipboard(text))}
            />
          )}
          {canEditEvent(mx, mEvent) && (
            <ActionRow
              icon={Icons.Pencil}
              label={t('Phone.message.edit')}
              onClick={() => act(() => onEdit(id))}
            />
          )}
          {canPinEvent && !redacted && (
            <ActionRow
              icon={Icons.Pin}
              label={pinned ? t('Phone.message.unpin') : t('Phone.message.pin')}
              onClick={handlePin}
            />
          )}
          {canDelete && (
            <ActionRow
              icon={Icons.Delete}
              label={t('Phone.message.delete')}
              critical
              onClick={() => setConfirm('delete')}
            />
          )}
          {!own && (
            <ActionRow
              icon={Icons.Flag}
              label={t('Phone.message.report')}
              critical
              onClick={() => setConfirm('report')}
            />
          )}
          {error && (
            <div className={`${listCss.confirm} ${listCss.error}`} role="alert">
              {error}
            </div>
          )}
        </>
      )}
    </BottomSheet>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useRecentEmoji } from '../../../../hooks/useRecentEmoji';
import { useRoomPinnedEvents } from '../../../../hooks/useRoomPinnedEvents';
import { canEditEvent } from '../../../../utils/room';
import { copyToClipboard } from '../../../../utils/dom';
import { haptic } from '../../../../plugins/android/ui';
import { StateEvent } from '../../../../../types/matrix/room';
import type { PhoneMessageActionsProps } from '../../../../features/room/RoomTimeline';
import { forwardMessageAtom } from '../../../../features/room/forward/forwardMessageAtom';
import { useDownloadMessage } from '../../../../features/room/message/messageFile';
import { remindMessageAtom } from '../../../../features/reminders/reminderAtoms';
import { useReminder } from '../../../../features/reminders/useReminders';
import { taskEditorAtom } from '../../../../features/tasks/taskEditorAtom';
import { useFindTasks } from '../../../../features/agents/reading/ReadingEntries';
import { useSaveMessage } from '../../../../features/room/saved/useSaveMessage';
import {
  getEventFacts,
  getMessageActionLabels,
  getMessageActions,
  getMessageText,
  MESSAGE_ACTION_ICONS,
  MessageAction,
} from '../../../../features/room/message/messageActions';
import { BottomSheet } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';
import * as listCss from '../conversations/conversations.css';
import { SelectText } from './SelectText';
import * as css from './room.css';

const QUICK_REACTION_COUNT = 6;
// Offered until the account has recent emoji of its own.
const DEFAULT_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '✅'];

// Long enough to read "Copied" before the sheet goes.
const COPIED_MS = 700;

type Confirm = 'delete' | 'report';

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
 * Long-press actions on a message: quick reactions, then the same list as the desktop menu.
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
  const setForward = useSetAtom(forwardMessageAtom);
  const setRemind = useSetAtom(remindMessageAtom);
  const makeTask = useSetAtom(taskEditorAtom);
  const [confirm, setConfirm] = useState<Confirm>();
  const [selecting, setSelecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Keeps the rows while the sheet slides out after `mEvent` is cleared.
  const [shownEvent, setShownEvent] = useState(openEvent);

  useEffect(() => {
    if (!openEvent) return;
    setShownEvent(openEvent);
    setConfirm(undefined);
    setSelecting(false);
    setCopied(false);
    setBusy(false);
    setError(undefined);
  }, [openEvent]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!copied || !openEvent) return undefined;
    const timer = window.setTimeout(() => closeRef.current(), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied, openEvent]);

  const mEvent = openEvent ?? shownEvent;
  const id = mEvent?.getId();
  const { saved, toggleSaved, error: saveError } = useSaveMessage(room.roomId, id ?? '');
  const reminder = !!useReminder(room.roomId, id ?? '');
  const { download, error: downloadError } = useDownloadMessage(mEvent);
  const text = mEvent && getMessageText(room, mEvent);
  const findTasks = useFindTasks(room, mEvent, text);
  if (!mEvent || !id) return null;

  const pinned = pinnedEvents.includes(id);
  const facts = getEventFacts(room, mEvent, mx.getSafeUserId());
  // The reactions row is this sheet's "React".
  const actions = getMessageActions({
    ...facts,
    canReact: !!canSendReaction,
    canPin: !!canPinEvent,
    canEdit: canEditEvent(mx, mEvent),
    canDelete: !!(canRedact || (canDeleteOwn && facts.own)),
    hasTranscript: !!findTasks,
  }).filter((action) => action !== 'reply_thread' || onReplyInThread);
  const labels = getMessageActionLabels(t, { saved, pinned, reminder });

  const shownError = error ?? saveError ?? downloadError;

  const act = (action: () => void) => {
    action();
    onClose();
  };

  const copy = (copiedText: string) => {
    copyToClipboard(copiedText);
    setCopied(true);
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

  const handleSave = async () => {
    if (busy) return;
    haptic('tick');
    setBusy(true);
    if (await toggleSaved()) onClose();
    setBusy(false);
  };

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    if (await download()) onClose();
    setBusy(false);
  };

  const handlers: Record<MessageAction, () => void> = {
    // The row of reactions stands in for this one.
    react: () => undefined,
    reply: () => act(() => onReply(id)),
    reply_thread: () => act(() => onReplyInThread?.(id)),
    copy_text: () => text && copy(text),
    download: handleDownload,
    forward: () => act(() => setForward({ room, mEvent })),
    save: handleSave,
    remind: () => act(() => setRemind({ room_id: room.roomId, event_id: id })),
    task: () => act(() => makeTask({ room, source: mEvent })),
    find_tasks: () => act(() => findTasks?.()),
    pin: handlePin,
    edit: () => act(() => onEdit(id)),
    delete: () => setConfirm('delete'),
    report: () => setConfirm('report'),
  };

  const confirmTitle: Record<Confirm, string> = {
    delete: t('Phone.message.delete_title'),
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

  let title = selecting ? t('Phone.message.select_title') : undefined;
  if (confirm) title = confirmTitle[confirm];

  return (
    <BottomSheet
      open={!!openEvent}
      onClose={onClose}
      title={title}
      label={title ? undefined : t('Phone.message.title')}
    >
      {selecting && text && !confirm && <SelectText text={text} copied={copied} onCopy={copy} />}
      {confirm && (
        <div className={listCss.confirm}>
          {confirm === 'delete' && <span>{t('Phone.message.delete_text')}</span>}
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
              {labels[confirm]}
            </button>
          </div>
        </div>
      )}
      {!confirm && !selecting && (
        <>
          {actions.includes('react') && (
            <QuickReactions
              onReact={(key) => {
                haptic('tick');
                act(() => onReactionToggle(id, key));
              }}
            />
          )}
          {text && (
            <button type="button" className={css.previewRow} onClick={() => setSelecting(true)}>
              <span className={css.preview}>{text}</span>
              <span className={css.previewSelect}>{t('Phone.message.select')}</span>
            </button>
          )}
          {actions
            .filter((action) => action !== 'react')
            .map((action) => (
              <ActionRow
                key={action}
                icon={copied && action === 'copy_text' ? Icons.Check : MESSAGE_ACTION_ICONS[action]}
                label={
                  copied && action === 'copy_text' ? t('Phone.settings.copied') : labels[action]
                }
                critical={action === 'delete' || action === 'report'}
                onClick={handlers[action]}
              />
            ))}
          {shownError && (
            <div className={`${listCss.confirm} ${listCss.error}`} role="alert">
              {shownError}
            </div>
          )}
        </>
      )}
    </BottomSheet>
  );
}

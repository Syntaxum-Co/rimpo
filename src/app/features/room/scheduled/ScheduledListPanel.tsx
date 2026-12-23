import React, { useState } from 'react';
import { Icon } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useAtomValue, useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { DateTimeChoice, formatWhen } from '../../../components/date-time-choice';
import { useEditor } from '../../../components/editor';
import { useAlive } from '../../../hooks/useAlive';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { haptic } from '../../../plugins/android/ui';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { messagePreviewText } from '../../../utils/previewText';
import type { PanelFrame } from '../composer/ComposerDialog';
import { FormattedField } from '../composer/FormattedField';
import { readEditorText } from '../composer/editorText';
import * as pickerCss from '../forward/ForwardPicker.css';
import * as css from '../composer/ComposerPanel.css';
import { isForThread, ScheduledMessage } from './scheduledList';
import { schedulingSupportAtom } from './scheduledState';
import { cancelScheduled, changeScheduled, ScheduleFailure, toScheduleError } from './scheduler';
import { failureText } from './schedulingText';
import { withNewText, writtenText } from './scheduledText';
import { useScheduledMessages } from './useScheduledMessages';

type EditProps = {
  room: Room;
  message: ScheduledMessage;
  onDone: () => void;
};

/** The text and the time of a scheduled message, and deleting it. */
function EditScheduled({ room, message, onDone }: EditProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const store = useStore();
  const alive = useAlive();
  const editor = useEditor();
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const support = useAtomValue(schedulingSupportAtom);
  const [sendAt, setSendAt] = useState(message.sendAt);
  const [step, setStep] = useState<'edit' | 'time' | 'delete'>('edit');
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ScheduleFailure>();

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
      haptic('confirm');
      if (alive()) onDone();
    } catch (error) {
      if (alive()) setFailure(toScheduleError(error).failure);
    } finally {
      if (alive()) setBusy(false);
    }
  };
  const save = () => {
    const content = withNewText(mx, room.roomId, message.content, editor, isMarkdown);
    if (content) run(() => changeScheduled(mx, store, room, message, content, sendAt));
  };
  const failed = failure && (
    <p className={pickerCss.Failed} role="alert">
      {failureText(t, failure)}
    </p>
  );

  if (step === 'delete') {
    return (
      <div className={css.Panel}>
        <p className={css.Text}>
          <strong>{t('Room.schedule.delete_title')}</strong>
          <br />
          {t('Room.schedule.delete_text')}
        </p>
        {failed}
        <div className={css.Actions}>
          <button
            type="button"
            className={css.Quiet}
            disabled={busy}
            onClick={() => {
              setFailure(undefined);
              setStep('edit');
            }}
          >
            {t('Room.schedule.keep')}
          </button>
          <button
            type="button"
            className={css.Critical}
            disabled={busy}
            onClick={() => run(() => cancelScheduled(mx, store, message))}
          >
            {t('Room.schedule.delete')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={css.Panel}>
      {/* It stays while a time is chosen: what was changed in the text is in it. */}
      <div hidden={step === 'time'}>
        <FormattedField
          editor={editor}
          initial={writtenText(message.content)}
          placeholder={t('Room.schedule.text')}
          onChange={() => setEmpty(!readEditorText(editor, isMarkdown))}
          onSubmit={save}
        />
      </div>
      {step === 'time' ? (
        <DateTimeChoice
          onChoose={(ts) => {
            setSendAt(ts);
            setStep('edit');
          }}
          confirmLabel={(when) => when}
          max={
            support.state === 'on' && support.maxDelay ? Date.now() + support.maxDelay : undefined
          }
          initial={sendAt}
        />
      ) : (
        <>
          <div className={css.Bleed}>
            <button
              type="button"
              className={css.Row}
              disabled={busy}
              onClick={() => setStep('time')}
            >
              <span className={css.RowContent}>
                <span className={css.RowTitle}>
                  {formatWhen(sendAt, i18n.language, hour24Clock)}
                </span>
                <span className={css.RowNote}>{t('Room.schedule.change_time')}</span>
              </span>
              <span className={css.RowMark}>
                <Icon size="100" src={Icons.ChevronRight} />
              </span>
            </button>
          </div>
          {failed}
          <div className={css.Actions}>
            <button
              type="button"
              className={`${css.QuietCritical} ${css.ActionsStart}`}
              disabled={busy}
              onClick={() => {
                setFailure(undefined);
                setStep('delete');
              }}
            >
              {t('Room.schedule.delete')}
            </button>
            <button type="button" className={css.Primary} disabled={busy || empty} onClick={save}>
              {busy ? t('Room.schedule.saving') : t('Room.schedule.save')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

type ScheduledListPanelProps = {
  Frame: PanelFrame;
  open: boolean;
  onClose: () => void;
  room: Room;
  threadRootId?: string;
};

/** What waits to be sent in a room or thread, soonest first; a tap opens a message to change it. */
export function ScheduledListPanel({
  Frame,
  open,
  onClose,
  room,
  threadRootId,
}: ScheduledListPanelProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const items = useScheduledMessages(room.roomId, threadRootId);
  const [editing, setEditing] = useState<ScheduledMessage>();

  return (
    <Frame
      open={open}
      onClose={onClose}
      title={editing ? t('Room.schedule.edit_title') : t('Room.schedule.list_title')}
    >
      {editing ? (
        <EditScheduled
          room={room}
          message={editing}
          onDone={() => {
            const others = items.some(({ delayId }) => delayId !== editing.delayId);
            if (others) setEditing(undefined);
            else onClose();
          }}
        />
      ) : (
        <div className={css.Panel}>
          {items.length === 0 && <p className={css.Text}>{t('Room.schedule.none')}</p>}
          <div className={css.List}>
            {items.map((item) => (
              <button
                key={item.delayId}
                type="button"
                className={css.Row}
                onClick={() => setEditing(item)}
              >
                <span className={css.RowContent}>
                  <span className={css.RowTitle}>{messagePreviewText(item.content)}</span>
                  <span className={css.RowNote}>
                    {formatWhen(item.sendAt, i18n.language, hour24Clock)}
                    {!threadRootId && isForThread(item) && ` · ${t('Room.schedule.in_thread')}`}
                  </span>
                </span>
                <span className={css.RowMark}>
                  <Icon size="100" src={Icons.ChevronRight} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Frame>
  );
}

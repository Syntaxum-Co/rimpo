import React, { useState } from 'react';
import { Spinner } from 'folds';
import { IContent, Room } from 'matrix-js-sdk';
import { useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { DateTimeChoice } from '../../../components/date-time-choice';
import { useAlive } from '../../../hooks/useAlive';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { haptic } from '../../../plugins/android/ui';
import { messagePreviewText } from '../../../utils/previewText';
import type { PanelFrame } from '../composer/ComposerDialog';
import * as pickerCss from '../forward/ForwardPicker.css';
import * as css from '../composer/ComposerPanel.css';
import { ScheduleFailure, scheduleMessage, toScheduleError } from './scheduler';
import { failureText, formatLimit } from './schedulingText';
import { useSchedulingSupport } from './useSchedulingSupport';

type SchedulePanelProps = {
  Frame: PanelFrame;
  open: boolean;
  onClose: () => void;
  room: Room;
  getContent: () => IContent | undefined;
  note?: string;
  onScheduled: () => void;
};

/**
 * When to send what is written. The choice of a time comes only when this server and this room
 * can schedule; otherwise it says why not. The text stays in the composer until it is scheduled.
 */
export function SchedulePanel({
  Frame,
  open,
  onClose,
  room,
  getContent,
  note,
  onScheduled,
}: SchedulePanelProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const store = useStore();
  const alive = useAlive();
  const [content] = useState(getContent);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ScheduleFailure>();
  const encrypted = room.hasEncryptionStateEvent() || failure === 'encrypted';
  const { support, retry } = useSchedulingSupport(open && !encrypted);

  const schedule = async (sendAt: number) => {
    if (!content || busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await scheduleMessage(mx, store, room, content, sendAt);
      haptic('confirm');
      if (!alive()) return;
      // The panel may have been closed while this ran, and something else written since.
      if (getContent()?.body === content.body) onScheduled();
      onClose();
    } catch (error) {
      if (alive()) setFailure(toScheduleError(error).failure);
    } finally {
      if (alive()) setBusy(false);
    }
  };

  const explain = (text: string, more?: string) => (
    <>
      <p className={css.Text}>{text}</p>
      {more && <p className={css.Note}>{more}</p>}
    </>
  );
  const kept = content && t('Room.schedule.kept');

  const render = () => {
    if (encrypted) return explain(t('Room.schedule.encrypted'), kept);
    if (support.state === 'checking') {
      return (
        <div className={css.Waiting} role="status" aria-label={t('Room.schedule.state_checking')}>
          <Spinner variant="Secondary" />
        </div>
      );
    }
    if (support.state === 'off') return explain(t('Room.schedule.off'), kept);
    if (support.state === 'too_short') {
      const limit = formatLimit(support.maxDelay, i18n.language);
      return explain(t('Room.schedule.too_short', { limit }), kept);
    }
    if (support.state === 'unknown') {
      return (
        <>
          {explain(t('Room.schedule.unknown'), kept)}
          <div className={css.Actions}>
            <button type="button" className={css.Primary} onClick={retry}>
              {t('Room.schedule.retry')}
            </button>
          </div>
        </>
      );
    }
    if (!content) return explain(t('Room.schedule.empty'));

    const maxDelay = support.state === 'on' ? support.maxDelay : undefined;
    return (
      <>
        <p className={pickerCss.Preview}>{messagePreviewText(content)}</p>
        {note && <p className={css.Note}>{note}</p>}
        <DateTimeChoice
          onChoose={schedule}
          confirmLabel={(when) => t('Room.schedule.confirm', { when })}
          max={maxDelay && Date.now() + maxDelay}
          busy={busy}
        />
        {failure && (
          <p className={pickerCss.Failed} role="alert">
            {failureText(t, failure)}
          </p>
        )}
        <p className={css.Note}>
          {maxDelay
            ? t('Room.schedule.hint_limit', { limit: formatLimit(maxDelay, i18n.language) })
            : t('Room.schedule.hint')}
        </p>
      </>
    );
  };

  return (
    <Frame open={open} onClose={onClose} title={t('Room.schedule.title')}>
      <div className={css.Panel}>{render()}</div>
    </Frame>
  );
}

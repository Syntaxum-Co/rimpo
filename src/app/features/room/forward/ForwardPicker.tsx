import React, { FormEvent, useCallback, useMemo, useState } from 'react';
import { Icon } from 'folds';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useAlive } from '../../../hooks/useAlive';
import { haptic } from '../../../plugins/android/ui';
import { messagePreviewText } from '../../../utils/previewText';
import { getForwardContent, getLatestContent } from './forwardContent';
import { NOTES_CHOICE } from '../../notes/notesChoice';
import { useNotesRoom } from '../../notes/useNotes';
import { RoomChoice } from './RoomChoice';
import * as css from './ForwardPicker.css';

type ForwardPickerProps = {
  room: Room;
  mEvent: MatrixEvent;
  onDone: () => void;
};

/**
 * Picks one room or person and sends them a copy of a message. Leaving an encrypted room is
 * said right above the button that does it.
 */
export function ForwardPicker({ room, mEvent, onDone }: ForwardPickerProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const [selectedId, setSelectedId] = useState<string>();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  const content = useMemo(() => getLatestContent(room, mEvent), [room, mEvent]);
  const preview = messagePreviewText(content);
  const notesRoom = useNotesRoom();
  const notes = selectedId === NOTES_CHOICE;
  const target = selectedId ? mx.getRoom(selectedId) ?? undefined : undefined;
  const leavesEncryption =
    !!target && room.hasEncryptionStateEvent() && !target.hasEncryptionStateEvent();

  const select = useCallback((roomId: string) => {
    setSelectedId(roomId);
    setFailed(false);
  }, []);

  const send = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!selectedId || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const roomId = notes ? await notesRoom() : selectedId;
      await mx.sendEvent(roomId, mEvent.getType() as any, getForwardContent(content) as any);
      haptic('confirm');
      if (alive()) onDone();
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setSending(false);
    }
  };

  let sendLabel = t('Room.forward.send');
  if (sending) sendLabel = t('Room.forward.sending');
  else if (leavesEncryption) sendLabel = t('Room.forward.warn_send');

  return (
    <form className={css.Picker} onSubmit={send}>
      {preview && <p className={css.Preview}>{preview}</p>}
      <RoomChoice label={t('Room.forward.list')} selectedId={selectedId} onSelect={select} />
      <div className={css.Footer}>
        {leavesEncryption && target && (
          <p className={css.Warning} role="alert">
            <Icon size="100" src={Icons.LockOpen} />
            <span>
              <strong>{t('Room.forward.warn_title')}</strong>{' '}
              {t('Room.forward.warn_text', { room: target.name })}
            </span>
          </p>
        )}
        {failed && (
          <p className={css.Failed} role="alert">
            {t('Room.forward.failed')}
          </p>
        )}
        <button type="submit" className={css.Send} disabled={!(target || notes) || sending}>
          {sendLabel}
        </button>
      </div>
    </form>
  );
}

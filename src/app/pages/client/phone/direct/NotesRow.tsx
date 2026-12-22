import React from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { notesRoomIdAtom } from '../../../../state/notesRoom';
import { NotesFace } from '../../../../features/notes/NotesFace';
import { useOpenNotes } from '../../../../features/notes/useNotes';
import { ListRow } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { formatConversationTime } from '../data/conversations';
import { lastPreviewEvent, roomPreview } from '../hooks/usePreview';
import { usePreviewLabels } from '../hooks/usePreviewLabels';
import * as css from '../conversations/conversations.css';

/** Notes, always first in Direct: the last one written, or what they are for. */
export function NotesRow() {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const labels = usePreviewLabels();
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  const { open, opening, failed } = useOpenNotes();
  const room = notesRoomId ? mx.getRoom(notesRoomId) : null;
  const last =
    room && lastPreviewEvent(room)
      ? roomPreview(room, mx.getSafeUserId(), true, labels)
      : undefined;

  let text = last?.text || t('Notes.row_text');
  if (opening) text = t('Notes.opening');

  return (
    <div className={css.rowTile}>
      <ListRow
        leading={
          <PhoneAvatar size={48} shape="circle">
            <NotesFace />
          </PhoneAvatar>
        }
        title={
          <span className={css.rowLine}>
            <span className={css.rowName}>{t('Notes.title')}</span>
            {last?.timestamp !== undefined && (
              <time className={css.rowTime} dateTime={new Date(last.timestamp).toISOString()}>
                {formatConversationTime(
                  last.timestamp,
                  Date.now(),
                  i18n.language,
                  t('Phone.conversations.yesterday')
                )}
              </time>
            )}
          </span>
        }
        subtitle={
          <span className={css.rowLine}>
            <span className={css.rowPreview}>{text}</span>
          </span>
        }
        onClick={open}
      />
      {failed && (
        <p role="alert" className={css.rowError}>
          {t('Notes.failed')}
        </p>
      )}
    </div>
  );
}

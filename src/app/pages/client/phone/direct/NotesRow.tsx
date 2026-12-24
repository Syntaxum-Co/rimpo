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
import { isOwnPreviewEvent, lastPreviewEvent, roomPreview } from '../hooks/usePreview';
import { usePreviewLabels } from '../hooks/usePreviewLabels';
import * as css from '../conversations/conversations.css';

/** The conversation with oneself, always first in Direct: its last message, or what it is for. */
export function NotesRow() {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const labels = usePreviewLabels();
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  const { open, opening, failed } = useOpenNotes();
  const room = notesRoomId ? mx.getRoom(notesRoomId) : null;
  const event = room ? lastPreviewEvent(room, isOwnPreviewEvent) : undefined;
  const last =
    room && event ? roomPreview(room, mx.getSafeUserId(), true, labels, event) : undefined;

  let text = last?.text || t('SelfChat.row_text');
  if (opening) text = t('SelfChat.opening');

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
            <span className={css.rowName}>{t('SelfChat.title')}</span>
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
          {t('SelfChat.failed')}
        </p>
      )}
    </div>
  );
}

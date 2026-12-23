import React, { useEffect, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useSetAtom } from 'jotai';
import { taskEditorAtom } from '../../../../features/tasks/taskEditorAtom';
import { useRoom } from '../../../../hooks/useRoom';
import type { PickFiles } from '../../../../features/room/RoomInput';
import { Icons } from '../../../../icons';
import type { ComposerAction } from '../../../../features/room/composer/useComposerExtras';
import { afterLayersClose, BottomSheet, ListRow } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';
import * as sheetCss from '../conversations/conversations.css';
import * as css from './room.css';

export type AttachChoices = {
  /** The composer's file picker. */
  pick: PickFiles;
  /** What else the composer offers. */
  actions: ComposerAction[];
  /** Writes a poll; left out where one can't be sent. */
  onPoll?: () => void;
};

type AttachSheetProps = {
  /** The sheet is open while set. */
  choices?: AttachChoices;
  onClose: () => void;
};

/**
 * Attach: Photo & video, Camera, File, Poll and a task. The system chooser opens inside the tap,
 * so the browser still counts it as a user gesture; the picked files go to Cinny's upload board.
 */
export function AttachSheet({ choices, onClose }: AttachSheetProps) {
  const { t } = useTranslation();
  const room = useRoom();
  const { threadRootId } = useParams();
  const makeTask = useSetAtom(taskEditorAtom);
  // Keeps the rows while the sheet slides out.
  const [shown, setShown] = useState(choices);
  useEffect(() => {
    if (choices) setShown(choices);
  }, [choices]);
  const open = choices ?? shown;
  const choose = (accept: string, capture?: 'environment') => {
    choices?.pick(accept, capture);
    onClose();
  };
  return (
    <BottomSheet open={!!choices} onClose={onClose} label={t('Phone.attach.title')}>
      <ActionRow
        icon={Icons.Photo}
        label={t('Phone.attach.media')}
        onClick={() => choose('image/*,video/*')}
      />
      <ActionRow
        icon={Icons.Camera}
        label={t('Phone.attach.camera')}
        onClick={() => choose('image/*', 'environment')}
      />
      <ActionRow icon={Icons.File} label={t('Phone.attach.file')} onClick={() => choose('*')} />
      {open?.onPoll && (
        <ActionRow
          icon={Icons.Chart}
          label={t('Polls.name')}
          onClick={() => {
            onClose();
            afterLayersClose(open.onPoll!);
          }}
        />
      )}
      <ActionRow
        icon={Icons.Tasks}
        label={t('Tasks.task')}
        onClick={() => {
          onClose();
          makeTask({ room, thread: threadRootId });
        }}
      />
      <div className={css.attachSeparator} />
      {open?.actions.map(({ icon, label, note, onClick }) => (
        <ListRow
          key={label}
          height={56}
          leading={
            <span className={sheetCss.sheetIcon}>
              <Icon src={icon} size="200" />
            </span>
          }
          title={label}
          subtitle={note}
          onClick={() => {
            onClose();
            // What it opens takes the place of this sheet in the history.
            afterLayersClose(onClick);
          }}
        />
      ))}
    </BottomSheet>
  );
}

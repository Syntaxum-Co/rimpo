import React from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useSetAtom } from 'jotai';
import { taskEditorAtom } from '../../../../features/tasks/taskEditorAtom';
import { useRoom } from '../../../../hooks/useRoom';
import type { PickFiles } from '../../../../features/room/RoomInput';
import { Icons } from '../../../../icons';
import { afterLayersClose, BottomSheet } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';

type AttachSheetProps = {
  /** The composer's file picker; the sheet is open while set. */
  pick?: PickFiles;
  /** Writes a poll; left out where one can't be sent. */
  onPoll?: () => void;
  onClose: () => void;
};

/**
 * Attach: Photo & video, Camera, File, Poll and a task. The system chooser opens inside the tap,
 * so the browser still counts it as a user gesture; the picked files go to Cinny's upload board.
 */
export function AttachSheet({ pick, onPoll, onClose }: AttachSheetProps) {
  const { t } = useTranslation();
  const room = useRoom();
  const { threadRootId } = useParams();
  const makeTask = useSetAtom(taskEditorAtom);
  const choose = (accept: string, capture?: 'environment') => {
    pick?.(accept, capture);
    onClose();
  };
  return (
    <BottomSheet open={!!pick} onClose={onClose} label={t('Phone.attach.title')}>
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
      {onPoll && (
        <ActionRow
          icon={Icons.Chart}
          label={t('Polls.name')}
          onClick={() => {
            onClose();
            afterLayersClose(onPoll);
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
    </BottomSheet>
  );
}

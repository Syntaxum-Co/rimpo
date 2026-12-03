import React from 'react';
import type { PickFiles } from '../../../../features/room/RoomInput';
import { Icons } from '../../../../icons';
import { BottomSheet } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';

type AttachSheetProps = {
  /** The composer's file picker; the sheet is open while set. */
  pick?: PickFiles;
  onClose: () => void;
};

/**
 * Attach: Photo & video, Camera and File. The system chooser opens inside the tap, so the
 * browser still counts it as a user gesture; the picked files go to Cinny's upload board.
 */
export function AttachSheet({ pick, onClose }: AttachSheetProps) {
  const choose = (accept: string, capture?: 'environment') => {
    pick?.(accept, capture);
    onClose();
  };
  return (
    <BottomSheet open={!!pick} onClose={onClose} label="Attach">
      <ActionRow
        icon={Icons.Photo}
        label="Photo & video"
        onClick={() => choose('image/*,video/*')}
      />
      <ActionRow
        icon={Icons.Camera}
        label="Camera"
        onClick={() => choose('image/*', 'environment')}
      />
      <ActionRow icon={Icons.File} label="File" onClick={() => choose('*')} />
    </BottomSheet>
  );
}

import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { roomThreadPath } from '../../pages/client/phone/data/roomInfo';

/** Opens a message in its room, or in its thread. */
export const useOpenReminder = () => {
  const navigate = useNavigate();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const { navigateRoom, navigateThread, getRoomNavigatePath } = useRoomNavigate();
  return useCallback(
    (roomId: string, eventId: string, threadRootId: string | undefined) => {
      if (!threadRootId || threadRootId === eventId) navigateRoom(roomId, eventId);
      else if (phone) {
        navigate(roomThreadPath(getRoomNavigatePath(roomId), undefined, threadRootId));
      } else navigateThread(roomId, threadRootId);
    },
    [navigate, phone, navigateRoom, navigateThread, getRoomNavigatePath]
  );
};

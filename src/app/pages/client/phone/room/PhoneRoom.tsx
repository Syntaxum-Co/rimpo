import React, { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RoomView, RoomViewPhone } from '../../../../features/room/RoomView';
import type { PickFiles } from '../../../../features/room/RoomInput';
import type { PhoneMessageActionsProps } from '../../../../features/room/RoomTimeline';
import { PowerLevelsContextProvider, usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { getHomePath } from '../../../pathUtils';
import { roomInfoPath } from '../data/roomInfo';
import { BackLayer } from '../chrome';
import { PhoneRoomHeader } from './PhoneRoomHeader';
import { MessageActionsSheet } from './MessageActionsSheet';
import { AttachSheet } from './AttachSheet';
import * as css from './room.css';

/**
 * Back for pushed phone screens, the same as system back: pop to the entry below, or, on a
 * cold deep link with nothing below, replace this screen with Conversations.
 */
export const usePhoneBack = (): (() => void) => {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (location.key === 'default') navigate(getHomePath(), { replace: true });
    else navigate(-1);
  }, [navigate, location.key]);
};

const renderMessageActions = (props: PhoneMessageActionsProps) => (
  <MessageActionsSheet {...props} />
);

/** The phone room screen: app bar, Slack-style timeline, and the composer above the keyboard. */
export function PhoneRoom() {
  const { t } = useTranslation();
  const { eventId } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const name = useRoomName(room);
  const powerLevels = usePowerLevels(room);
  const back = usePhoneBack();
  const [pick, setPick] = useState<PickFiles>();
  const closeAttach = useCallback(() => setPick(undefined), []);

  const openRoomInfo = useCallback(
    () => navigate(roomInfoPath(pathname, eventId), { replace: true }),
    [navigate, pathname, eventId]
  );

  const composer = useMemo(
    () => ({
      placeholder: direct
        ? t('Phone.room.placeholder_direct', { name })
        : t('Phone.room.placeholder', { name }),
      // A function in state must be wrapped, or React would call it as an updater.
      onAttach: (picker: PickFiles) => setPick(() => picker),
      BackLayer,
    }),
    [direct, name, t]
  );
  const timeline = useMemo(() => ({ renderMessageActions }), []);

  const phone: RoomViewPhone = {
    header: <PhoneRoomHeader onBack={back} onRoomInfo={openRoomInfo} />,
    timeline,
    composer,
  };

  return (
    <PowerLevelsContextProvider value={powerLevels}>
      <div className={css.screen}>
        <RoomView eventId={eventId} phone={phone} />
      </div>
      <AttachSheet pick={pick} onClose={closeAttach} />
    </PowerLevelsContextProvider>
  );
}

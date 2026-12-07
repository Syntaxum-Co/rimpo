import React from 'react';
import { useCallEmbed } from '../hooks/useCallEmbed';
import { useSelectedRoom } from '../hooks/router/useSelectedRoom';
import { ScreenSize, useScreenSizeContext } from '../hooks/useScreenSize';
import { lazyNamed } from '../utils/lazyNamed';

// The call bar loads only once there is a call.
const CallStatus = lazyNamed(() => import('../features/call-status/CallStatus'), 'CallStatus');

export function CallStatusRenderer() {
  const callEmbed = useCallEmbed();
  const selectedRoom = useSelectedRoom();

  const screenSize = useScreenSizeContext();

  if (!callEmbed) return null;

  if (screenSize === ScreenSize.Mobile && callEmbed.roomId === selectedRoom) return null;

  return <CallStatus callEmbed={callEmbed} />;
}

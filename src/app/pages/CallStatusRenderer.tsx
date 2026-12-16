import React from 'react';
import { useCallEmbed } from '../hooks/useCallEmbed';
import { ScreenSize, useScreenSizeContext } from '../hooks/useScreenSize';
import { lazyNamed } from '../utils/lazyNamed';

// The call bar loads only once there is a call.
const CallStatus = lazyNamed(() => import('../features/call-status/CallStatus'), 'CallStatus');

export function CallStatusRenderer() {
  const callEmbed = useCallEmbed();

  const screenSize = useScreenSizeContext();

  if (!callEmbed) return null;

  // Phones show the call on their own screen and bar (PhoneShell).
  if (screenSize === ScreenSize.Mobile) return null;

  return <CallStatus callEmbed={callEmbed} />;
}

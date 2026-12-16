import { useEffect, useState } from 'react';
import { CallEmbed } from '../../../../plugins/call';
import { useCallJoined } from '../../../../hooks/useCallEmbed';

// When the user joined each call, so the screen and its bar show the same running time.
const joinedAt = new WeakMap<CallEmbed, number>();

/** When the user joined this call, or undefined while it connects. */
export const useCallSince = (embed: CallEmbed): number | undefined => {
  const joined = useCallJoined(embed);
  const [since, setSince] = useState(() => joinedAt.get(embed));
  useEffect(() => {
    if (!joined) return;
    if (!joinedAt.has(embed)) joinedAt.set(embed, Date.now());
    setSince(joinedAt.get(embed));
  }, [embed, joined]);
  return since;
};

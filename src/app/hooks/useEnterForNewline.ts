import { useSetting } from '../state/hooks/settings';
import { settingsAtom } from '../state/settings';
import { mobileOrTablet } from '../utils/user-agent';

/**
 * Whether Enter starts a new line instead of sending. Always on phones and tablets: their
 * keyboards have no Shift + Enter, and the send button is at hand.
 */
export const useEnterForNewline = (): boolean => {
  const [enterForNewline] = useSetting(settingsAtom, 'enterForNewline');
  return enterForNewline || mobileOrTablet();
};

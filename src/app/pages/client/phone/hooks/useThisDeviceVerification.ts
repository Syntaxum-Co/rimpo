import { useEffect } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useCrossSigningActive } from '../../../../hooks/useCrossSigning';
import {
  useDeviceVerificationStatus,
  VerificationStatus,
} from '../../../../hooks/useDeviceVerificationStatus';
import { VERIFY_DEVICE_PATH } from '../../../paths';
import { getVerifyDevicePath } from '../../../pathUtils';
import { shouldPromptVerification, VERIFY_PROMPT_KEY } from '../data/verifyPrompt';

export type ThisDeviceVerification = {
  crossSigningActive: boolean;
  status: VerificationStatus;
};

/** Whether the account has cross-signing, and this session's verification status. */
export const useThisDeviceVerification = (): ThisDeviceVerification => {
  const mx = useMatrixClient();
  const crossSigningActive = useCrossSigningActive();
  const status = useDeviceVerificationStatus(
    mx.getCrypto(),
    mx.getSafeUserId(),
    mx.getDeviceId() ?? undefined
  );
  return { crossSigningActive, status };
};

// Storage can be unavailable (private modes, a WebView without DOM storage). The in-memory copy
// still asks once per page load then, so the prompt never comes back on each navigation.
let promptedInMemory: string | null = null;

const readPrompted = (): string | null => {
  try {
    return window.sessionStorage.getItem(VERIFY_PROMPT_KEY) ?? promptedInMemory;
  } catch {
    return promptedInMemory;
  }
};

const writePrompted = (deviceId: string) => {
  promptedInMemory = deviceId;
  try {
    window.sessionStorage.setItem(VERIFY_PROMPT_KEY, deviceId);
  } catch {
    // See promptedInMemory.
  }
};

/**
 * Opens "Protect this device" once per session on top of the current screen, as soon as the
 * phone knows this session is unverified and the account can verify it. Phone UI only.
 */
export const useVerifyPrompt = (): void => {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { crossSigningActive, status } = useThisDeviceVerification();
  const deviceId = mx.getDeviceId() ?? undefined;
  const onVerifyScreen = matchPath(VERIFY_DEVICE_PATH, pathname) !== null;

  useEffect(() => {
    // Reaching the screen any other way (banner, deep link) counts as the prompt too.
    if (onVerifyScreen && deviceId) writePrompted(deviceId);
    const prompt = shouldPromptVerification({
      crossSigningActive,
      status,
      deviceId,
      promptedDeviceId: readPrompted(),
      onVerifyScreen,
    });
    if (!prompt || !deviceId) return;
    writePrompted(deviceId);
    navigate(getVerifyDevicePath());
  }, [crossSigningActive, status, deviceId, onVerifyScreen, navigate]);
};

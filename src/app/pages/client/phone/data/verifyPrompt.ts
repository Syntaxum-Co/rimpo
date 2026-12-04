import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';

/** sessionStorage key holding the device ID the phone already sent to "Protect this device". */
export const VERIFY_PROMPT_KEY = 'rimpo.phone.verifyPrompted';

export type VerifyPromptInput = {
  /** The account has cross-signing set up (its master key is in secret storage). */
  crossSigningActive: boolean;
  status: VerificationStatus;
  deviceId: string | undefined;
  /** The device ID recorded by an earlier prompt in this browser session, if any. */
  promptedDeviceId: string | null;
  onVerifyScreen: boolean;
};

/**
 * Whether the phone should open "Protect this device" now: once per session (a new sign-in is
 * a new device, so it is asked again), only for an unverified device of an account that can be
 * verified, and not while the screen is already open.
 */
export const shouldPromptVerification = ({
  crossSigningActive,
  status,
  deviceId,
  promptedDeviceId,
  onVerifyScreen,
}: VerifyPromptInput): boolean =>
  crossSigningActive &&
  status === VerificationStatus.Unverified &&
  !!deviceId &&
  promptedDeviceId !== deviceId &&
  !onVerifyScreen;

/** Whether the conversation list shows the "Verify this device" banner. */
export const showVerifyBanner = (crossSigningActive: boolean, status: VerificationStatus) =>
  crossSigningActive && status === VerificationStatus.Unverified;

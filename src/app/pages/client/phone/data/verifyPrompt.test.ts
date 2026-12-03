import { describe, expect, it } from 'vitest';
import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';
import { shouldPromptVerification, showVerifyBanner, VerifyPromptInput } from './verifyPrompt';

const unverified: VerifyPromptInput = {
  crossSigningActive: true,
  status: VerificationStatus.Unverified,
  deviceId: 'NEWDEVICE',
  promptedDeviceId: null,
  onVerifyScreen: false,
};

describe('shouldPromptVerification', () => {
  it('prompts an unverified device of an account with cross-signing', () => {
    expect(shouldPromptVerification(unverified)).toBe(true);
  });

  it('prompts only once per device in a session', () => {
    expect(shouldPromptVerification({ ...unverified, promptedDeviceId: 'NEWDEVICE' })).toBe(false);
  });

  it('prompts again after signing in as a new device in the same session', () => {
    expect(shouldPromptVerification({ ...unverified, promptedDeviceId: 'OLDDEVICE' })).toBe(true);
  });

  it('does not prompt without cross-signing (nothing to verify against)', () => {
    expect(shouldPromptVerification({ ...unverified, crossSigningActive: false })).toBe(false);
  });

  it.each([
    VerificationStatus.Unknown,
    VerificationStatus.Verified,
    VerificationStatus.Unsupported,
  ])('does not prompt while the status is %s', (status) => {
    expect(shouldPromptVerification({ ...unverified, status })).toBe(false);
  });

  it('does not prompt without a device ID or on the screen itself', () => {
    expect(shouldPromptVerification({ ...unverified, deviceId: undefined })).toBe(false);
    expect(shouldPromptVerification({ ...unverified, onVerifyScreen: true })).toBe(false);
  });
});

describe('showVerifyBanner', () => {
  it('shows only for an unverified device of an account with cross-signing', () => {
    expect(showVerifyBanner(true, VerificationStatus.Unverified)).toBe(true);
    expect(showVerifyBanner(false, VerificationStatus.Unverified)).toBe(false);
    expect(showVerifyBanner(true, VerificationStatus.Unknown)).toBe(false);
    expect(showVerifyBanner(true, VerificationStatus.Verified)).toBe(false);
  });
});

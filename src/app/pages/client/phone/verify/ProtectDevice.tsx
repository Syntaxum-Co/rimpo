import React, {
  ButtonHTMLAttributes,
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ShowSasCallbacks,
  VerificationPhase,
  VerificationRequest,
} from 'matrix-js-sdk/lib/crypto-api';
import { VerificationMethod } from 'matrix-js-sdk/lib/types';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';
import {
  useSecretStorageDefaultKeyId,
  useSecretStorageKeyContent,
} from '../../../../hooks/useSecretStorage';
import {
  useVerificationRequestPhase,
  useVerifierCancel,
  useVerifierShowSas,
} from '../../../../hooks/useVerificationRequest';
import { decodeAndCheckRecoveryKey } from '../../../../components/SecretStorage';
import { verifyWithRecoveryKey } from '../../../../components/ManualVerification';
import {
  RecoveryKeyDisplay,
  SetupVerification,
} from '../../../../components/DeviceVerificationSetup';
import { haptic } from '../../../../plugins/android/ui';
import { getHomePath } from '../../../pathUtils';
import { BottomSheet, TopAppBar, useRipple } from '../chrome';
import { rippleHost } from '../chrome/chrome.css';
import { useThisDeviceVerification } from '../hooks/useThisDeviceVerification';
import * as css from './verify.css';

type ButtonVariant = 'primary' | 'outlined' | 'text';

const BUTTON_CLASS: Record<ButtonVariant, string> = {
  primary: css.primaryButton,
  outlined: css.outlinedButton,
  text: css.textButton,
};

type PhoneButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  variant: ButtonVariant;
  busy?: boolean;
};

/** A full-width 48 dp button with ripple. `busy` keeps it focusable but inert. */
function PhoneButton({ variant, busy, onClick, type = 'button', ...rest }: PhoneButtonProps) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      // eslint-disable-next-line react/button-has-type
      type={type}
      ref={ref}
      className={classNames(BUTTON_CLASS[variant], rippleHost)}
      aria-disabled={busy || undefined}
      onPointerDown={onPointerDown}
      onClick={(event) => {
        if (busy) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...rest}
    />
  );
}

function Waiting({ children }: { children: ReactNode }) {
  return (
    <div className={css.waiting} role="status">
      <span className={css.spinner} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className={css.heading}>{title}</h2>
      <p className={css.text}>{children}</p>
    </>
  );
}

/* Confirm on another device */

type CompareEmojiProps = { sas: ShowSasCallbacks };

/** The 7 SAS emoji with their names, 4 per row, and the match / mismatch answers. */
function CompareEmoji({ sas }: CompareEmojiProps) {
  const [confirming, setConfirming] = useState(false);
  const emoji = sas.sas.emoji ?? [];

  const handleMatch = () => {
    haptic('confirm');
    setConfirming(true);
    sas.confirm().catch(() => setConfirming(false));
  };

  return (
    <>
      <Intro title="Compare the emoji">
        Check that your other device shows these emoji, in the same order.
      </Intro>
      <ul className={css.emojiGrid} aria-label="Emoji to compare">
        {emoji.map(([glyph, name], index) => (
          // eslint-disable-next-line react/no-array-index-key
          <li key={`${name}-${index}`} className={css.emojiItem}>
            <span className={css.emojiGlyph} aria-hidden>
              {glyph}
            </span>
            <span className={css.emojiName}>{name}</span>
          </li>
        ))}
      </ul>
      {confirming ? (
        <Waiting>Waiting for your other device to confirm…</Waiting>
      ) : (
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={handleMatch}>
            They match
          </PhoneButton>
          <PhoneButton variant="text" onClick={() => sas.mismatch()}>
            They don’t match
          </PhoneButton>
        </div>
      )}
    </>
  );
}

type SasVerifierProps = {
  verifier: NonNullable<VerificationRequest['verifier']>;
  sas?: ShowSasCallbacks;
  onSas: (sas: ShowSasCallbacks) => void;
  onCancel: () => void;
};

function SasVerifier({ verifier, sas, onSas, onCancel }: SasVerifierProps) {
  useVerifierShowSas(verifier, onSas);
  useVerifierCancel(verifier, onCancel);

  useEffect(() => {
    // Rejects when either side cancels; the request's phase reports that.
    verifier.verify().catch(() => undefined);
  }, [verifier]);

  if (!sas) return <Waiting>Starting the comparison…</Waiting>;
  return <CompareEmoji sas={sas} />;
}

type SasStepProps = { request: VerificationRequest; onDone: () => void; onEnd: () => void };

function SasStep({ request, onDone, onEnd }: SasStepProps) {
  const phase = useVerificationRequestPhase(request);
  const [sas, setSas] = useState<ShowSasCallbacks>();
  const { verifier } = request;

  // The phone asked, so it starts the emoji comparison once the other device is ready.
  useEffect(() => {
    if (phase === VerificationPhase.Ready && request.initiatedByMe) {
      request.startVerification(VerificationMethod.Sas).catch(onEnd);
    }
  }, [phase, request, onEnd]);

  useEffect(() => {
    if (phase === VerificationPhase.Done) onDone();
    if (phase === VerificationPhase.Cancelled) onEnd();
  }, [phase, onDone, onEnd]);

  if (phase === VerificationPhase.Started && verifier) {
    return <SasVerifier verifier={verifier} sas={sas} onSas={setSas} onCancel={onEnd} />;
  }
  if (phase === VerificationPhase.Cancelled) {
    return null; // the parent shows the outcome
  }
  if (phase === VerificationPhase.Ready || phase === VerificationPhase.Started) {
    return <Waiting>Starting the comparison…</Waiting>;
  }
  return (
    <>
      <Intro title="Confirm on another device">
        Accept the request in rimpo or another Matrix app where you’re already signed in.
      </Intro>
      <Waiting>Waiting for your other device…</Waiting>
    </>
  );
}

type DeviceStepProps = { onDone: () => void; onBack: () => void };

/** Sends a self-verification request and walks it through to the emoji comparison. */
function DeviceStep({ onDone, onBack }: DeviceStepProps) {
  const mx = useMatrixClient();
  const [attempt, setAttempt] = useState(0);
  const [request, setRequest] = useState<VerificationRequest>();
  const [outcome, setOutcome] = useState<'failed' | 'cancelled'>();

  useEffect(() => {
    let current: VerificationRequest | undefined;
    let alive = true;
    setRequest(undefined);
    setOutcome(undefined);
    const crypto = mx.getCrypto();
    if (!crypto) {
      setOutcome('failed');
      return undefined;
    }
    crypto.requestOwnUserVerification().then(
      (created) => {
        if (!alive) {
          created.cancel().catch(() => undefined);
          return;
        }
        current = created;
        setRequest(created);
      },
      () => alive && setOutcome('failed')
    );
    return () => {
      alive = false;
      // Leaving the step (or the screen) withdraws a request that is still open.
      if (
        current &&
        current.phase !== VerificationPhase.Done &&
        current.phase !== VerificationPhase.Cancelled
      ) {
        current.cancel().catch(() => undefined);
      }
    };
  }, [mx, attempt]);

  const handleEnd = useCallback(() => setOutcome('cancelled'), []);

  if (outcome) {
    return (
      <>
        <Intro title={outcome === 'failed' ? 'Couldn’t send the request' : 'Verification stopped'}>
          {outcome === 'failed'
            ? 'Check your connection and try again.'
            : 'This device wasn’t verified. If the emoji didn’t match, try again or use your recovery key.'}
        </Intro>
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </PhoneButton>
          <PhoneButton variant="text" onClick={onBack}>
            Back
          </PhoneButton>
        </div>
      </>
    );
  }

  return (
    <>
      {request ? (
        <SasStep request={request} onDone={onDone} onEnd={handleEnd} />
      ) : (
        <Waiting>Sending the request…</Waiting>
      )}
      <div className={css.spacer} />
      <PhoneButton variant="text" onClick={onBack}>
        Cancel
      </PhoneButton>
    </>
  );
}

/* Use recovery key */

type KeyStepProps = { keyId: string; onDone: () => void; onBack: () => void };

function KeyStep({ keyId, onDone, onBack }: KeyStepProps) {
  const mx = useMatrixClient();
  const keyContent = useSecretStorageKeyContent(keyId);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fieldId = useId();
  const errorId = useId();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = value.trim();
    if (busy || !typed || !keyContent) return;
    setBusy(true);
    setError(undefined);
    let decoded: Uint8Array;
    try {
      decoded = await decodeAndCheckRecoveryKey(mx, keyContent, typed);
    } catch {
      setBusy(false);
      setError('That recovery key doesn’t match. Check it and try again.');
      return;
    }
    try {
      await verifyWithRecoveryKey(mx, keyId, decoded);
    } catch {
      setBusy(false);
      setError('Couldn’t verify this device. Check your connection and try again.');
      return;
    }
    onDone();
  };

  return (
    <form className={css.form} onSubmit={handleSubmit} noValidate>
      <Intro title="Use recovery key">
        Enter the recovery key you saved when you set up secure messaging.
      </Intro>
      <label className={css.field} htmlFor={fieldId}>
        <span className={css.fieldLabel}>Recovery key</span>
        <input
          id={fieldId}
          className={css.fieldInput}
          name="recoveryKey"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          readOnly={busy}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
      </label>
      {error && (
        <p id={errorId} className={css.error} role="alert">
          {error}
        </p>
      )}
      <div className={css.actions}>
        <PhoneButton type="submit" variant="primary" busy={busy || !keyContent}>
          {busy ? 'Checking…' : 'Continue'}
        </PhoneButton>
        <PhoneButton variant="text" onClick={onBack} disabled={busy}>
          Cancel
        </PhoneButton>
      </div>
    </form>
  );
}

/* Set up secure messaging (no cross-signing yet) */

function SetupStep({ onDone }: { onDone: () => void }) {
  const [recoveryKey, setRecoveryKey] = useState<string>();
  return (
    <div className={css.setup}>
      {recoveryKey ? (
        <>
          <RecoveryKeyDisplay recoveryKey={recoveryKey} />
          <PhoneButton variant="primary" onClick={onDone}>
            Done
          </PhoneButton>
        </>
      ) : (
        <SetupVerification
          onComplete={setRecoveryKey}
          errorText="Couldn’t set up secure messaging. Check your connection and try again."
        />
      )}
    </div>
  );
}

/* Screen */

type Step = 'choose' | 'device' | 'key' | 'setup';

/**
 * "Protect this device": verify this session from another device (emoji comparison) or with
 * the recovery key, or set up secure messaging when the account has none. Skipping is allowed
 * after a warning. Leaving returns to the screen below (the conversation list after sign-in).
 */
export function ProtectDevice() {
  const navigate = useNavigate();
  const location = useLocation();
  const { crossSigningActive, status } = useThisDeviceVerification();
  const keyId = useSecretStorageDefaultKeyId();
  const [step, setStep] = useState<Step>('choose');
  const [confirmSkip, setConfirmSkip] = useState(false);
  const finished = useRef(false);

  // A cold deep link has no entry below it to go back to.
  const coldLink = location.key === 'default';

  const leave = useCallback(
    (verified = false) => {
      if (finished.current) return;
      finished.current = true;
      if (verified) haptic('confirm');
      if (coldLink) navigate(getHomePath(), { replace: true });
      else navigate(-1);
    },
    [coldLink, navigate]
  );

  const handleVerified = useCallback(() => leave(true), [leave]);

  // Verified in any way, including from another device while this screen is open. Setting up
  // secure messaging verifies the device too, but the recovery key must be shown first.
  useEffect(() => {
    if (status === VerificationStatus.Verified && step !== 'setup' && !confirmSkip) {
      handleVerified();
    }
  }, [status, step, confirmSkip, handleVerified]);

  const backToChoose = useCallback(() => setStep('choose'), []);

  const handleSkip = () => {
    if (coldLink) {
      // Like screens opened from a sheet: close its layer, then replace this entry.
      setConfirmSkip(false);
      finished.current = true;
      navigate(getHomePath(), { replace: true });
      return;
    }
    // Back over the sheet's entry and this screen's in one step.
    finished.current = true;
    navigate(-2);
  };

  return (
    <div className={css.screen}>
      <TopAppBar title="Protect this device" onBack={() => leave()} />
      <div className={css.body}>
        {step === 'choose' && crossSigningActive && (
          <>
            <Intro title="Confirm it’s you">
              Verify this phone so it can read your encrypted messages. Use a device where you’re
              already signed in, or your recovery key.
            </Intro>
            <div className={css.actions}>
              <PhoneButton variant="primary" onClick={() => setStep('device')}>
                Confirm on another device
              </PhoneButton>
              {keyId && (
                <PhoneButton variant="outlined" onClick={() => setStep('key')}>
                  Use recovery key
                </PhoneButton>
              )}
            </div>
            <div className={css.spacer} />
            <PhoneButton variant="text" onClick={() => setConfirmSkip(true)}>
              Skip for now
            </PhoneButton>
          </>
        )}
        {step === 'choose' && !crossSigningActive && (
          <>
            <Intro title="Set up secure messaging">
              Secure messaging keeps encrypted conversations readable on every device you sign in
              to. You’ll get a recovery key to keep somewhere safe.
            </Intro>
            <div className={css.actions}>
              <PhoneButton variant="primary" onClick={() => setStep('setup')}>
                Set up secure messaging
              </PhoneButton>
            </div>
            <div className={css.spacer} />
            <PhoneButton variant="text" onClick={() => leave()}>
              Not now
            </PhoneButton>
          </>
        )}
        {step === 'device' && <DeviceStep onDone={handleVerified} onBack={backToChoose} />}
        {step === 'key' && keyId && (
          <KeyStep keyId={keyId} onDone={handleVerified} onBack={backToChoose} />
        )}
        {step === 'setup' && <SetupStep onDone={handleVerified} />}
      </div>
      <BottomSheet
        open={confirmSkip}
        onClose={() => setConfirmSkip(false)}
        title="Skip verification?"
      >
        <div className={css.confirm}>
          <span>
            Until you verify this device, encrypted messages won’t be readable on it. You can verify
            it later from your conversations.
          </span>
          <div className={css.confirmActions}>
            <button type="button" className={css.flatButton} onClick={() => setConfirmSkip(false)}>
              Cancel
            </button>
            <button type="button" className={css.flatButton} onClick={handleSkip}>
              Skip
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

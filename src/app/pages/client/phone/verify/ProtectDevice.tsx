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
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const emoji = sas.sas.emoji ?? [];

  const handleMatch = () => {
    haptic('confirm');
    setConfirming(true);
    sas.confirm().catch(() => setConfirming(false));
  };

  return (
    <>
      <Intro title={t('Phone.verify.compare_title')}>{t('Phone.verify.compare_text')}</Intro>
      <ul className={css.emojiGrid} aria-label={t('Phone.verify.compare_label')}>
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
        <Waiting>{t('Phone.verify.waiting_confirm')}</Waiting>
      ) : (
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={handleMatch}>
            {t('Phone.verify.match')}
          </PhoneButton>
          <PhoneButton variant="text" onClick={() => sas.mismatch()}>
            {t('Phone.verify.mismatch')}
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
  const { t } = useTranslation();
  useVerifierShowSas(verifier, onSas);
  useVerifierCancel(verifier, onCancel);

  useEffect(() => {
    // Rejects when either side cancels; the request's phase reports that.
    verifier.verify().catch(() => undefined);
  }, [verifier]);

  if (!sas) return <Waiting>{t('Phone.verify.starting')}</Waiting>;
  return <CompareEmoji sas={sas} />;
}

type SasStepProps = { request: VerificationRequest; onDone: () => void; onEnd: () => void };

function SasStep({ request, onDone, onEnd }: SasStepProps) {
  const { t } = useTranslation();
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
    return <Waiting>{t('Phone.verify.starting')}</Waiting>;
  }
  return (
    <>
      <Intro title={t('Phone.verify.device')}>{t('Phone.verify.device_text')}</Intro>
      <Waiting>{t('Phone.verify.waiting_device')}</Waiting>
    </>
  );
}

type DeviceStepProps = { onDone: () => void; onBack: () => void };

/** Sends a self-verification request and walks it through to the emoji comparison. */
function DeviceStep({ onDone, onBack }: DeviceStepProps) {
  const { t } = useTranslation();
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
        <Intro
          title={
            outcome === 'failed' ? t('Phone.verify.failed_title') : t('Phone.verify.stopped_title')
          }
        >
          {outcome === 'failed' ? t('Phone.verify.failed_text') : t('Phone.verify.stopped_text')}
        </Intro>
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={() => setAttempt((n) => n + 1)}>
            {t('Phone.common.try_again')}
          </PhoneButton>
          <PhoneButton variant="text" onClick={onBack}>
            {t('Phone.common.back')}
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
        <Waiting>{t('Phone.verify.sending')}</Waiting>
      )}
      <div className={css.spacer} />
      <PhoneButton variant="text" onClick={onBack}>
        {t('Phone.common.cancel')}
      </PhoneButton>
    </>
  );
}

/* Use recovery key */

type KeyStepProps = { keyId: string; onDone: () => void; onBack: () => void };

function KeyStep({ keyId, onDone, onBack }: KeyStepProps) {
  const { t } = useTranslation();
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
      setError(t('Phone.verify.key_mismatch'));
      return;
    }
    try {
      await verifyWithRecoveryKey(mx, keyId, decoded);
    } catch {
      setBusy(false);
      setError(t('Phone.verify.key_failed'));
      return;
    }
    onDone();
  };

  return (
    <form className={css.form} onSubmit={handleSubmit} noValidate>
      <Intro title={t('Phone.verify.key')}>{t('Phone.verify.key_text')}</Intro>
      <label className={css.field} htmlFor={fieldId}>
        <span className={css.fieldLabel}>{t('Phone.verify.key_label')}</span>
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
          {busy ? t('Phone.verify.checking') : t('Phone.common.continue')}
        </PhoneButton>
        <PhoneButton variant="text" onClick={onBack} disabled={busy}>
          {t('Phone.common.cancel')}
        </PhoneButton>
      </div>
    </form>
  );
}

/* Set up secure messaging (no cross-signing yet) */

function SetupStep({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [recoveryKey, setRecoveryKey] = useState<string>();
  return (
    <div className={css.setup}>
      {recoveryKey ? (
        <>
          <RecoveryKeyDisplay recoveryKey={recoveryKey} />
          <PhoneButton variant="primary" onClick={onDone}>
            {t('Phone.common.done')}
          </PhoneButton>
        </>
      ) : (
        <SetupVerification onComplete={setRecoveryKey} errorText={t('Phone.verify.setup_failed')} />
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
  const { t } = useTranslation();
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
      <TopAppBar title={t('Phone.verify.title')} onBack={() => leave()} />
      <div className={css.body}>
        {step === 'choose' && crossSigningActive && (
          <>
            <Intro title={t('Phone.verify.choose_title')}>{t('Phone.verify.choose_text')}</Intro>
            <div className={css.actions}>
              <PhoneButton variant="primary" onClick={() => setStep('device')}>
                {t('Phone.verify.device')}
              </PhoneButton>
              {keyId && (
                <PhoneButton variant="outlined" onClick={() => setStep('key')}>
                  {t('Phone.verify.key')}
                </PhoneButton>
              )}
            </div>
            <div className={css.spacer} />
            <PhoneButton variant="text" onClick={() => setConfirmSkip(true)}>
              {t('Phone.verify.skip_for_now')}
            </PhoneButton>
          </>
        )}
        {step === 'choose' && !crossSigningActive && (
          <>
            <Intro title={t('Phone.verify.setup')}>{t('Phone.verify.setup_text')}</Intro>
            <div className={css.actions}>
              <PhoneButton variant="primary" onClick={() => setStep('setup')}>
                {t('Phone.verify.setup')}
              </PhoneButton>
            </div>
            <div className={css.spacer} />
            <PhoneButton variant="text" onClick={() => leave()}>
              {t('Phone.verify.not_now')}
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
        title={t('Phone.verify.skip_title')}
      >
        <div className={css.confirm}>
          <span>{t('Phone.verify.skip_text')}</span>
          <div className={css.confirmActions}>
            <button type="button" className={css.flatButton} onClick={() => setConfirmSkip(false)}>
              {t('Phone.common.cancel')}
            </button>
            <button type="button" className={css.flatButton} onClick={handleSkip}>
              {t('Phone.verify.skip')}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

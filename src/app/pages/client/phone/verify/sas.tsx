import React, { ButtonHTMLAttributes, ReactNode, useEffect, useState } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { ShowSasCallbacks, VerificationRequest } from 'matrix-js-sdk/lib/crypto-api';
import { useVerifierCancel, useVerifierShowSas } from '../../../../hooks/useVerificationRequest';
import { haptic } from '../../../../plugins/android/ui';
import { useRipple } from '../chrome';
import { rippleHost } from '../chrome/chrome.css';
import * as css from './verify.css';

/*
 * The pieces of the phone verification screens shared by ProtectDevice (this device asks)
 * and the incoming verification sheet (another session asks).
 */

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
export function PhoneButton({
  variant,
  busy,
  onClick,
  type = 'button',
  ...rest
}: PhoneButtonProps) {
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

export function Waiting({ children }: { children: ReactNode }) {
  return (
    <div className={css.waiting} role="status">
      <span className={css.spinner} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

export function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className={css.heading}>{title}</h2>
      <p className={css.text}>{children}</p>
    </>
  );
}

type CompareEmojiProps = { sas: ShowSasCallbacks };

/** The 7 SAS emoji with their names, 4 per row, and the match / mismatch answers. */
export function CompareEmoji({ sas }: CompareEmojiProps) {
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

export function SasVerifier({ verifier, sas, onSas, onCancel }: SasVerifierProps) {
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

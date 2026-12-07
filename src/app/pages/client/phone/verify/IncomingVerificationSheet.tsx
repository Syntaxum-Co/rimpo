import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ShowSasCallbacks,
  VerificationPhase,
  VerificationRequest,
} from 'matrix-js-sdk/lib/crypto-api';
import { useVerificationRequestPhase } from '../../../../hooks/useVerificationRequest';
import { BottomSheet } from '../chrome';
import { Intro, PhoneButton, SasVerifier, Waiting } from './sas';
import * as css from './verify.css';

type IncomingVerificationSheetProps = { request: VerificationRequest; onExit: () => void };

/**
 * Another session of this account asks to verify: the phone face of Cinny's incoming
 * device verification dialog. The request and its phases are Cinny's; the sheet only presents
 * them. Closing the sheet before the end cancels the request, as Cinny's close button does.
 */
export function IncomingVerificationSheet({ request, onExit }: IncomingVerificationSheetProps) {
  const { t } = useTranslation();
  const phase = useVerificationRequestPhase(request);
  const [sas, setSas] = useState<ShowSasCallbacks>();
  const [accepting, setAccepting] = useState(false);

  const handleCancel = useCallback(() => {
    if (request.phase !== VerificationPhase.Done && request.phase !== VerificationPhase.Cancelled) {
      request.cancel().catch(() => undefined);
    }
    onExit();
  }, [request, onExit]);

  const accept = () => {
    setAccepting(true);
    request.accept().catch(() => setAccepting(false));
  };

  let body: React.ReactNode;
  if (phase === VerificationPhase.Requested) {
    body = (
      <>
        <Intro title={t('Phone.verify.incoming_title')}>{t('Phone.verify.incoming_text')}</Intro>
        <div className={css.actions}>
          <PhoneButton variant="primary" busy={accepting} onClick={accept}>
            {accepting ? t('Phone.verify.accepting') : t('Phone.verify.accept')}
          </PhoneButton>
          <PhoneButton variant="text" onClick={handleCancel}>
            {t('Phone.verify.decline')}
          </PhoneButton>
        </div>
      </>
    );
  } else if (phase === VerificationPhase.Ready) {
    // The other session asked, so it starts the emoji comparison.
    body = <Waiting>{t('Phone.verify.waiting_device')}</Waiting>;
  } else if (phase === VerificationPhase.Started && request.verifier) {
    body = (
      <SasVerifier verifier={request.verifier} sas={sas} onSas={setSas} onCancel={handleCancel} />
    );
  } else if (phase === VerificationPhase.Done) {
    body = (
      <>
        <Intro title={t('Phone.verify.incoming_done_title')}>
          {t('Phone.verify.incoming_done_text')}
        </Intro>
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={onExit}>
            {t('Phone.common.done')}
          </PhoneButton>
        </div>
      </>
    );
  } else if (phase === VerificationPhase.Cancelled) {
    body = (
      <>
        <Intro title={t('Phone.verify.stopped_title')}>
          {t('Phone.verify.incoming_stopped_text')}
        </Intro>
        <div className={css.actions}>
          <PhoneButton variant="primary" onClick={onExit}>
            {t('Phone.verify.close')}
          </PhoneButton>
        </div>
      </>
    );
  } else {
    body = <Waiting>{t('Phone.verify.starting')}</Waiting>;
  }

  return (
    <BottomSheet open onClose={handleCancel} label={t('Phone.verify.incoming_label')}>
      <div className={css.sheetBody} data-incoming-verification>
        {body}
      </div>
    </BottomSheet>
  );
}

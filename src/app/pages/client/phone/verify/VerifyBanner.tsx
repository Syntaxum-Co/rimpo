import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { getVerifyDevicePath } from '../../../pathUtils';
import { useRipple } from '../chrome';
import { rippleHost } from '../chrome/chrome.css';
import { showVerifyBanner } from '../data/verifyPrompt';
import { useThisDeviceVerification } from '../hooks/useThisDeviceVerification';
import * as css from './verify.css';

/**
 * Slim row under the conversation list's top app bar while this session is unverified. It
 * cannot be dismissed: it is the way back to "Protect this device" after skipping it.
 */
export function VerifyBanner() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { crossSigningActive, status } = useThisDeviceVerification();
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();

  if (!showVerifyBanner(crossSigningActive, status)) return null;

  return (
    <button
      ref={ref}
      type="button"
      className={classNames(css.banner, rippleHost)}
      onPointerDown={onPointerDown}
      onClick={() => navigate(getVerifyDevicePath())}
    >
      <Icon className={css.bannerIcon} src={Icons.ShieldAlert} size="200" />
      <span className={css.bannerText}>{t('Phone.verify.banner')}</span>
      <Icon className={css.bannerChevron} src={Icons.ChevronRight} size="200" />
    </button>
  );
}

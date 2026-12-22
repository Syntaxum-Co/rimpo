import React from 'react';
import { useTranslation } from 'react-i18next';
import { getExpiredSession } from '../../state/expiredSession';
import { useAutoDiscoveryInfo } from '../../hooks/useAutoDiscoveryInfo';
import * as css from './styles.css';

const bare = (url: string) => url.replace(/\/+$/, '');

/** Whose session the server ended on this device, when it belongs to the chosen server. */
export const useExpiredUserId = (): string | undefined => {
  const baseUrl = useAutoDiscoveryInfo()['m.homeserver'].base_url;
  const expired = getExpiredSession();
  return expired && bare(expired.baseUrl) === bare(baseUrl) ? expired.userId : undefined;
};

/** Says whose session ended, and that their encrypted messages are still on this device. */
export function ExpiredSessionNotice() {
  const { t } = useTranslation();
  const userId = useExpiredUserId();
  if (!userId) return null;
  return (
    <div role="status" className={css.Notice} data-expired-session>
      <strong className={css.NoticeTitle}>{t('Pages.auth.expired_title', { userId })}</strong>
      <span>{t('Pages.auth.expired_text')}</span>
    </div>
  );
}

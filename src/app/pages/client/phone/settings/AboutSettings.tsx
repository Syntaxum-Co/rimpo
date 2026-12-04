import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { clientVersion } from '../../../../clientVersion';
import { clearCacheAndReload } from '../../../../../client/initMatrix';
import rimpoIcon from '../../../../../../public/rimpo-icon.svg';
import { getSettingsPath } from '../../../pathUtils';
import { RIMPO_REPOSITORY_URL } from '../../../auth/AuthFooter';
import { ConfirmSheet, FormScreen, Section } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { SettingsRow } from './common';
import * as css from './settings.css';

type Credit = {
  /** A product name, shown as is. */
  name: string;
  /** Translation key of the line under it. */
  summary: string;
  url: string;
};

// The attributions from Cinny's About page; rimpo and Cinny are both AGPL-3.0.
const CREDITS: Credit[] = [
  {
    name: 'rimpo',
    summary: 'Phone.settings.credit_rimpo',
    url: RIMPO_REPOSITORY_URL,
  },
  {
    name: 'Cinny',
    summary: 'Phone.settings.credit_cinny',
    url: 'https://github.com/cinnyapp/cinny',
  },
  {
    name: 'matrix-js-sdk',
    summary: 'Phone.settings.credit_matrix',
    url: 'https://github.com/matrix-org/matrix-js-sdk',
  },
  {
    name: 'twemoji-colr',
    summary: 'Phone.settings.credit_twemoji_colr',
    url: 'https://github.com/mozilla/twemoji-colr',
  },
  {
    name: 'Twemoji',
    summary: 'Phone.settings.credit_twemoji',
    url: 'https://twemoji.twitter.com',
  },
  {
    name: 'Material sound resources',
    summary: 'Phone.settings.credit_sounds',
    url: 'https://material.io/design/sound/sound-resources.html',
  },
];

const openExternal = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

/** About: the app and its version, the open source credits and licenses, and the cache. */
export function AboutSettings() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const back = usePhoneBack(getSettingsPath());
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <FormScreen title={t('Phone.settings.about')} onBack={back} data-phone-settings>
      <Section>
        <div className={css.aboutHero}>
          <img className={css.appTile} src={rimpoIcon} alt="" />
          <div>
            <div className={css.aboutName}>rimpo</div>
            <div className={css.aboutText}>
              {t('Phone.settings.version', { version: clientVersion })}
            </div>
            <div className={css.aboutText}>{t('Phone.settings.about_text')}</div>
          </div>
        </div>
      </Section>
      <Section title={t('Phone.settings.licenses')}>
        {CREDITS.map((credit) => (
          <SettingsRow
            key={credit.name}
            icon={credit.name === 'rimpo' ? Icons.Code : Icons.License}
            title={credit.name}
            summary={t(credit.summary)}
            external
            onClick={() => openExternal(credit.url)}
          />
        ))}
      </Section>
      <Section title={t('Phone.settings.storage')}>
        <SettingsRow
          icon={Icons.Refresh}
          title={t('Phone.settings.clear_cache')}
          summary={t('Phone.settings.clear_cache_summary')}
          onClick={() => setClearing(true)}
        />
      </Section>
      <ConfirmSheet
        open={clearing}
        onClose={() => setClearing(false)}
        title={t('Phone.settings.clear_cache_title')}
        text={t('Phone.settings.clear_cache_text')}
        action={t('Phone.settings.clear_cache_action')}
        busyAction={t('Phone.settings.clearing')}
        busy={busy}
        onConfirm={() => {
          setBusy(true);
          clearCacheAndReload(mx);
        }}
      />
    </FormScreen>
  );
}

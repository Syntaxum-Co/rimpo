import React, { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text, Icon, Button, toRem } from 'folds';
import { Icons } from '../../../icons';
import { SettingsPage } from '../SettingsPage';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { clientVersion } from '../../../clientVersion';
import rimpoLogo from '../../../../../public/rimpo-icon.svg';
import { clearCacheAndReload } from '../../../../client/initMatrix';
import { useMatrixClient } from '../../../hooks/useMatrixClient';

type Credit = {
  name: string;
  href: string;
  owner: string;
  ownerHref: string;
  /** Other people wrote parts of it too. */
  shared?: boolean;
  license: string;
  licenseHref: string;
};

const AGPL = 'https://www.gnu.org/licenses/agpl-3.0.html';
const APACHE = 'http://www.apache.org/licenses/LICENSE-2.0';
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';

const CREDITS: Credit[] = [
  {
    name: 'Cinny',
    href: 'https://github.com/cinnyapp/cinny',
    owner: 'Ajay Bura',
    ownerHref: 'https://github.com/cinnyapp/cinny',
    shared: true,
    license: 'GNU AGPL-3.0',
    licenseHref: AGPL,
  },
  {
    name: 'matrix-js-sdk',
    href: 'https://github.com/matrix-org/matrix-js-sdk',
    owner: 'The Matrix.org Foundation C.I.C',
    ownerHref: 'https://matrix.org/foundation',
    license: 'Apache 2.0',
    licenseHref: APACHE,
  },
  {
    name: 'twemoji-colr',
    href: 'https://github.com/mozilla/twemoji-colr',
    owner: 'Mozilla Foundation',
    ownerHref: 'https://mozilla.org/',
    license: 'Apache 2.0',
    licenseHref: APACHE,
  },
  {
    name: 'Twemoji',
    href: 'https://twemoji.twitter.com',
    owner: 'Twitter, Inc',
    ownerHref: 'https://twemoji.twitter.com',
    shared: true,
    license: 'CC-BY 4.0',
    licenseHref: CC_BY,
  },
  {
    name: 'Material sound resources',
    href: 'https://material.io/design/sound/sound-resources.html',
    owner: 'Google',
    ownerHref: 'https://google.com',
    license: 'CC-BY 4.0',
    licenseHref: CC_BY,
  },
];

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} rel="noreferrer noopener" target="_blank">
      {children}
    </a>
  );
}

type AboutProps = {
  requestClose: () => void;
};
export function About({ requestClose }: AboutProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();

  return (
    <SettingsPage title={t('Phone.settings.about')} requestClose={requestClose}>
      <Box gap="400">
        <Box shrink="No">
          <img style={{ width: toRem(60), height: toRem(60) }} src={rimpoLogo} alt="" />
        </Box>
        <Box direction="Column" gap="300">
          <Box direction="Column" gap="100">
            <Box gap="100" alignItems="End">
              <Text size="H3">rimpo</Text>
              <Text size="T200">{clientVersion}</Text>
            </Box>
            <Text>{t('Phone.settings.about_text')}</Text>
          </Box>

          <Box gap="200" wrap="Wrap">
            <Button
              as="a"
              href="https://github.com/cinnyapp/cinny"
              rel="noreferrer noopener"
              target="_blank"
              variant="Primary"
              fill="Soft"
              size="300"
              radii="300"
              before={<Icon src={Icons.Code} size="100" />}
            >
              <Text size="B300">{t('Pages.settings.cinny_source')}</Text>
            </Button>
            <Button
              as="a"
              href="https://cinny.in/#sponsor"
              rel="noreferrer noopener"
              target="_blank"
              variant="Primary"
              fill="Soft"
              size="300"
              radii="300"
              before={<Icon src={Icons.Heart} size="100" />}
            >
              <Text size="B300">{t('Pages.settings.cinny_support')}</Text>
            </Button>
          </Box>
        </Box>
      </Box>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Phone.settings.storage')}</Text>
        <SequenceCard
          className={SequenceCardStyle}
          variant="SurfaceVariant"
          direction="Column"
          gap="400"
        >
          <SettingTile
            title={t('Phone.settings.clear_cache')}
            description={t('Phone.settings.clear_cache_text')}
            after={
              <Button
                onClick={() => clearCacheAndReload(mx)}
                variant="Primary"
                fill="Soft"
                size="300"
                radii="300"
                outlined
              >
                <Text size="B300">{t('Phone.settings.clear_cache_action')}</Text>
              </Button>
            }
          />
        </SequenceCard>
      </Box>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Phone.settings.licenses')}</Text>
        <SequenceCard
          className={SequenceCardStyle}
          variant="SurfaceVariant"
          direction="Column"
          gap="400"
        >
          <Box as="ul" direction="Column" gap="300" style={{ margin: 0, padding: 0 }}>
            {CREDITS.map(({ name, href, owner, ownerHref, shared, license, licenseHref }) => (
              <Box as="li" key={name} direction="Column">
                <Text size="T300">
                  <ExternalLink href={href}>{name}</ExternalLink>
                </Text>
                <Text size="T200" priority="300">
                  ©{' '}
                  <ExternalLink href={ownerHref}>
                    {shared ? t('Pages.about.contributors', { name: owner }) : owner}
                  </ExternalLink>
                  {' · '}
                  <ExternalLink href={licenseHref}>{license}</ExternalLink>
                </Text>
              </Box>
            ))}
          </Box>
          <Text size="T200">
            <ExternalLink href="https://github.com/Syntaxum-Co/rimpo">
              {t('Pages.about.source')}
            </ExternalLink>
          </Text>
        </SequenceCard>
      </Box>
    </SettingsPage>
  );
}

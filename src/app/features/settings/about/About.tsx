import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text, Icon, Button, config, toRem } from 'folds';
import { Icons } from '../../../icons';
import { SettingsPage } from '../SettingsPage';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { clientVersion } from '../../../clientVersion';
import rimpoLogo from '../../../../../public/rimpo-icon.svg';
import { clearCacheAndReload } from '../../../../client/initMatrix';
import { useMatrixClient } from '../../../hooks/useMatrixClient';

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
          <Box
            as="ul"
            direction="Column"
            gap="200"
            style={{
              margin: 0,
              paddingLeft: config.space.S400,
            }}
          >
            <li>
              <Text size="T300">
                rimpo is based on{' '}
                <a
                  href="https://github.com/cinnyapp/cinny"
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  Cinny
                </a>{' '}
                by Ajay Bura and contributors. Both are licensed under the{' '}
                <a
                  href="https://www.gnu.org/licenses/agpl-3.0.html"
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  GNU AGPL-3.0
                </a>
                ; the{' '}
                <a
                  href="https://github.com/Syntaxum-Co/rimpo"
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  source code of rimpo
                </a>{' '}
                is available to everyone who uses it.
              </Text>
            </li>
            <li>
              <Text size="T300">
                The{' '}
                <a
                  href="https://github.com/matrix-org/matrix-js-sdk"
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  matrix-js-sdk
                </a>{' '}
                is ©{' '}
                <a href="https://matrix.org/foundation" rel="noreferrer noopener" target="_blank">
                  The Matrix.org Foundation C.I.C
                </a>{' '}
                used under the terms of{' '}
                <a
                  href="http://www.apache.org/licenses/LICENSE-2.0"
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  Apache 2.0
                </a>
                .
              </Text>
            </li>
            <li>
              <Text size="T300">
                The{' '}
                <a
                  href="https://github.com/mozilla/twemoji-colr"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  twemoji-colr
                </a>{' '}
                font is ©{' '}
                <a href="https://mozilla.org/" target="_blank" rel="noreferrer noopener">
                  Mozilla Foundation
                </a>{' '}
                used under the terms of{' '}
                <a
                  href="http://www.apache.org/licenses/LICENSE-2.0"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Apache 2.0
                </a>
                .
              </Text>
            </li>
            <li>
              <Text size="T300">
                The{' '}
                <a href="https://twemoji.twitter.com" target="_blank" rel="noreferrer noopener">
                  Twemoji
                </a>{' '}
                emoji art is ©{' '}
                <a href="https://twemoji.twitter.com" target="_blank" rel="noreferrer noopener">
                  Twitter, Inc and other contributors
                </a>{' '}
                used under the terms of{' '}
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  CC-BY 4.0
                </a>
                .
              </Text>
            </li>
            <li>
              <Text size="T300">
                The{' '}
                <a
                  href="https://material.io/design/sound/sound-resources.html"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Material sound resources
                </a>{' '}
                are ©{' '}
                <a href="https://google.com" target="_blank" rel="noreferrer noopener">
                  Google
                </a>{' '}
                used under the terms of{' '}
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  CC-BY 4.0
                </a>
                .
              </Text>
            </li>
          </Box>
        </SequenceCard>
      </Box>
    </SettingsPage>
  );
}

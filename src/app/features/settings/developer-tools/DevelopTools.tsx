import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text, Switch, Button } from 'folds';
import { SettingsPage } from '../SettingsPage';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import {
  AccountDataEditor,
  AccountDataSubmitCallback,
} from '../../../components/AccountDataEditor';
import { copyToClipboard } from '../../../utils/dom';
import { AccountData } from './AccountData';

type DeveloperToolsProps = {
  requestClose: () => void;
};
export function DeveloperTools({ requestClose }: DeveloperToolsProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const [developerTools, setDeveloperTools] = useSetting(settingsAtom, 'developerTools');
  const [expand, setExpend] = useState(false);
  const [accountDataType, setAccountDataType] = useState<string | null>();

  const submitAccountData: AccountDataSubmitCallback = useCallback(
    async (type, content) => {
      await mx.setAccountData(type, content);
    },
    [mx]
  );

  if (accountDataType !== undefined) {
    return (
      <AccountDataEditor
        type={accountDataType ?? undefined}
        content={accountDataType ? mx.getAccountData(accountDataType)?.getContent() : undefined}
        submitChange={submitAccountData}
        requestClose={() => setAccountDataType(undefined)}
      />
    );
  }

  return (
    <SettingsPage title={t('Pages.settings.developer')} requestClose={requestClose}>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.options')}</Text>
        <SequenceCard
          className={SequenceCardStyle}
          variant="SurfaceVariant"
          direction="Column"
          gap="400"
        >
          <SettingTile
            title={t('Pages.settings.developer_enable')}
            after={<Switch variant="Primary" value={developerTools} onChange={setDeveloperTools} />}
          />
        </SequenceCard>
        {developerTools && (
          <SequenceCard
            className={SequenceCardStyle}
            variant="SurfaceVariant"
            direction="Column"
            gap="400"
          >
            <SettingTile
              title={t('Pages.settings.access_token')}
              description={t('Pages.settings.access_token_hint')}
              after={
                <Button
                  onClick={() => copyToClipboard(mx.getAccessToken() ?? '<NO_ACCESS_TOKEN_FOUND>')}
                  variant="Secondary"
                  fill="Soft"
                  size="300"
                  radii="300"
                  outlined
                >
                  <Text size="B300">{t('Pages.settings.copy')}</Text>
                </Button>
              }
            />
          </SequenceCard>
        )}
      </Box>
      {developerTools && (
        <AccountData expand={expand} onExpandToggle={setExpend} onSelect={setAccountDataType} />
      )}
    </SettingsPage>
  );
}

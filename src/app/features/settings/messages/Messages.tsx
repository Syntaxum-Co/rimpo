import React from 'react';
import { Box, Switch, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { KeySymbol } from '../../../utils/key-symbol';
import { isMacOS } from '../../../utils/user-agent';
import { SequenceCardStyle } from '../styles.css';
import { SettingsPage } from '../SettingsPage';
import { SchedulingSetting } from '../../room/scheduled/SchedulingSetting';

type ToggleKey =
  | 'enterForNewline'
  | 'isMarkdown'
  | 'hideActivity'
  | 'hideMembershipEvents'
  | 'hideNickAvatarEvents'
  | 'showHiddenEvents';

function Toggle({
  setting,
  title,
  description,
  inverted,
}: {
  setting: ToggleKey;
  title: string;
  description?: string;
  /** The setting stores the opposite of what the row says. */
  inverted?: boolean;
}) {
  const [value, setValue] = useSetting(settingsAtom, setting);
  return (
    <SequenceCard className={SequenceCardStyle} variant="SurfaceVariant" direction="Column">
      <SettingTile
        title={title}
        description={description}
        after={
          <Switch
            variant="Primary"
            aria-label={title}
            value={inverted ? !value : value}
            onChange={(on) => setValue(inverted ? !on : on)}
          />
        }
      />
    </SequenceCard>
  );
}

/** Desktop only: how the composer behaves, and what a conversation shows besides messages. */
export function Messages({ requestClose }: { requestClose: () => void }) {
  const { t } = useTranslation();
  const sendKeys = `${isMacOS() ? KeySymbol.Command : 'Ctrl'} + Enter`;

  return (
    <SettingsPage title={t('Phone.settings.messages_section')} requestClose={requestClose}>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.writing_section')}</Text>
        <Toggle
          setting="enterForNewline"
          title={t('Pages.settings.enter_newline')}
          description={t('Pages.settings.enter_newline_hint', { keys: sendKeys })}
        />
        <Toggle
          setting="isMarkdown"
          title={t('Pages.settings.markdown')}
          description={t('Pages.settings.markdown_hint')}
        />
        <SequenceCard className={SequenceCardStyle} variant="SurfaceVariant" direction="Column">
          <SchedulingSetting />
        </SequenceCard>
      </Box>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.privacy_section')}</Text>
        <Toggle
          setting="hideActivity"
          inverted
          title={t('Pages.settings.share_activity')}
          description={t('Pages.settings.share_activity_hint')}
        />
      </Box>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.timeline_section')}</Text>
        <Toggle
          setting="hideMembershipEvents"
          inverted
          title={t('Pages.settings.show_membership')}
        />
        <Toggle setting="hideNickAvatarEvents" inverted title={t('Pages.settings.show_profile')} />
        <Toggle
          setting="showHiddenEvents"
          title={t('Pages.settings.show_hidden')}
          description={t('Pages.settings.show_hidden_hint')}
        />
      </Box>
    </SettingsPage>
  );
}

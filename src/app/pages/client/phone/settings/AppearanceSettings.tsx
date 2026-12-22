import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import { getSettingsPath } from '../../../pathUtils';
import { FormScreen, PickerSheet, Section, SwitchRow, ValueRow } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { THEME_LABELS, ThemeChoice, themeChoice, themeSettings } from '../data/settings';

const THEME_CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];

/** Appearance: the theme as a radio sheet, and the display switches that matter on a phone. */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const back = usePhoneBack(getSettingsPath());
  const [swipeToReply, setSwipeToReply] = useSetting(settingsAtom, 'swipeToReply');
  const [useSystemTheme, setUseSystemTheme] = useSetting(settingsAtom, 'useSystemTheme');
  const [themeId, setThemeId] = useSetting(settingsAtom, 'themeId');
  const [hour24Clock, setHour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [mediaAutoLoad, setMediaAutoLoad] = useSetting(settingsAtom, 'mediaAutoLoad');
  const [urlPreview, setUrlPreview] = useSetting(settingsAtom, 'urlPreview');
  const [picker, setPicker] = useState(false);
  const closePicker = useCallback(() => setPicker(false), []);
  const theme = themeChoice({ useSystemTheme, themeId });

  const choose = (choice: ThemeChoice) => {
    const next = themeSettings(choice);
    if (next.themeId) setThemeId(next.themeId);
    setUseSystemTheme(next.useSystemTheme);
    setPicker(false);
  };

  return (
    <FormScreen title={t('Phone.settings.appearance')} onBack={back} data-phone-settings>
      <Section title={t('Phone.settings.theme_section')}>
        <ValueRow
          title={t('Phone.settings.theme')}
          value={t(THEME_LABELS[theme])}
          onClick={() => setPicker(true)}
        />
      </Section>
      <Section title={t('Phone.settings.messages_section')}>
        <SwitchRow
          title={t('Phone.settings.clock_24')}
          subtitle={t('Phone.settings.clock_24_hint')}
          checked={hour24Clock}
          onChange={setHour24Clock}
        />
        <SwitchRow
          title={t('Phone.settings.media_auto')}
          subtitle={t('Phone.settings.media_auto_hint')}
          checked={mediaAutoLoad}
          onChange={setMediaAutoLoad}
        />
        <SwitchRow
          title={t('Phone.settings.link_previews')}
          subtitle={t('Phone.settings.link_previews_hint')}
          checked={urlPreview}
          onChange={setUrlPreview}
        />
        <SwitchRow
          title={t('Room.settings.swipe')}
          subtitle={t('Room.settings.swipe_hint')}
          checked={swipeToReply}
          onChange={setSwipeToReply}
        />
      </Section>
      <PickerSheet
        open={picker}
        onClose={closePicker}
        title={t('Phone.settings.theme')}
        options={THEME_CHOICES.map((choice) => ({ value: choice, label: t(THEME_LABELS[choice]) }))}
        selected={theme}
        onSelect={choose}
      />
    </FormScreen>
  );
}

import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguageChoice } from '../../../../hooks/useLanguageChoice';
import { useSetting } from '../../../../state/hooks/settings';
import { MessageSpacing, settingsAtom } from '../../../../state/settings';
import {
  DARK_PALETTES,
  LIGHT_PALETTES,
  SPACING_LABELS,
  SPACINGS,
  textSizes,
  THEME_CHOICES,
  THEME_LABELS,
} from '../../../../features/settings/appearance/options';
import { useThemeChoice } from '../../../../features/settings/appearance/useAppearance';
import { getSettingsPath } from '../../../pathUtils';
import { FormScreen, PickerSheet, Section, SwitchRow, ValueRow } from '../chrome';
import { SchedulingRow } from './SchedulingRow';
import { usePhoneBack } from '../hooks/usePhoneBack';

type Picker = 'language' | 'theme' | 'light' | 'dark' | 'size' | 'spacing';

/** Appearance, as on desktop: the theme and its colors, text size, and how messages look. */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const back = usePhoneBack(getSettingsPath());
  const [swipeToReply, setSwipeToReply] = useSetting(settingsAtom, 'swipeToReply');
  const language = useLanguageChoice();
  const { choice, palettes, setChoice, setPalette } = useThemeChoice();
  const [pageZoom, setPageZoom] = useSetting(settingsAtom, 'pageZoom');
  const [spacing, setSpacing] = useSetting(settingsAtom, 'messageSpacing');
  const [hour24Clock, setHour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [mediaAutoLoad, setMediaAutoLoad] = useSetting(settingsAtom, 'mediaAutoLoad');
  const [urlPreview, setUrlPreview] = useSetting(settingsAtom, 'urlPreview');
  const [picker, setPicker] = useState<Picker>();
  const close = useCallback(() => setPicker(undefined), []);

  const pick =
    <T extends string>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      close();
    };
  const named = (items: { value: string; label: string }[]) =>
    items.map(({ value, label }) => ({ value, label: t(label) }));
  const nameOf = (items: { value: string; label: string }[], value: string) =>
    named(items).find((item) => item.value === value)?.label ?? value;

  return (
    <FormScreen title={t('Phone.settings.appearance')} onBack={back} data-phone-settings>
      <Section title={t('Phone.settings.theme_section')}>
        <ValueRow
          title={t('Common.language')}
          value={language.options.find(({ value }) => value === language.choice)?.label}
          onClick={() => setPicker('language')}
        />
        <ValueRow
          title={t('Phone.settings.theme')}
          value={t(THEME_LABELS[choice])}
          onClick={() => setPicker('theme')}
        />
        {choice !== 'dark' && (
          <ValueRow
            title={t('Pages.settings.light_colors')}
            value={nameOf(LIGHT_PALETTES, palettes.light)}
            onClick={() => setPicker('light')}
          />
        )}
        {choice !== 'light' && (
          <ValueRow
            title={t('Pages.settings.dark_colors')}
            value={nameOf(DARK_PALETTES, palettes.dark)}
            onClick={() => setPicker('dark')}
          />
        )}
        <ValueRow
          title={t('Pages.settings.text_size')}
          value={`${pageZoom}%`}
          onClick={() => setPicker('size')}
        />
      </Section>
      <Section title={t('Phone.settings.messages_section')}>
        <ValueRow
          title={t('Pages.settings.spacing')}
          value={t(SPACING_LABELS[spacing])}
          onClick={() => setPicker('spacing')}
        />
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
        <SchedulingRow />
      </Section>
      <PickerSheet
        open={picker === 'language'}
        onClose={close}
        title={t('Common.language')}
        options={language.options}
        selected={language.choice}
        onSelect={pick(language.choose)}
      />
      <PickerSheet
        open={picker === 'theme'}
        onClose={close}
        title={t('Phone.settings.theme')}
        options={THEME_CHOICES.map((value) => ({ value, label: t(THEME_LABELS[value]) }))}
        selected={choice}
        onSelect={pick(setChoice)}
      />
      <PickerSheet
        open={picker === 'light'}
        onClose={close}
        title={t('Pages.settings.light_colors')}
        options={named(LIGHT_PALETTES)}
        selected={palettes.light}
        onSelect={pick((value) => setPalette('light', value))}
      />
      <PickerSheet
        open={picker === 'dark'}
        onClose={close}
        title={t('Pages.settings.dark_colors')}
        options={named(DARK_PALETTES)}
        selected={palettes.dark}
        onSelect={pick((value) => setPalette('dark', value))}
      />
      <PickerSheet
        open={picker === 'size'}
        onClose={close}
        title={t('Pages.settings.text_size')}
        options={textSizes(pageZoom).map((size) => ({ value: String(size), label: `${size}%` }))}
        selected={String(pageZoom)}
        onSelect={pick((size) => setPageZoom(Number(size)))}
      />
      <PickerSheet
        open={picker === 'spacing'}
        onClose={close}
        title={t('Pages.settings.spacing')}
        options={SPACINGS.map((value) => ({ value, label: t(SPACING_LABELS[value]) }))}
        selected={spacing}
        onSelect={pick((value: MessageSpacing) => setSpacing(value))}
      />
    </FormScreen>
  );
}

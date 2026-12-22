import React, { FormEventHandler, useState } from 'react';
import dayjs from 'dayjs';
import { Box, Button, Input, Switch, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import { useDateFormatItems } from '../../../hooks/useDateFormat';
import { useLanguageChoice } from '../../../hooks/useLanguageChoice';
import { useSetting } from '../../../state/hooks/settings';
import { MessageLayout, settingsAtom } from '../../../state/settings';
import { timeDayMonYear } from '../../../utils/time';
import { SequenceCardStyle } from '../styles.css';
import { SettingsPage } from '../SettingsPage';
import { SettingsSelect } from '../SettingsSelect';
import {
  DARK_PALETTES,
  LAYOUT_LABELS,
  LIGHT_PALETTES,
  SPACING_LABELS,
  SPACINGS,
  textSizes,
  THEME_CHOICES,
  THEME_LABELS,
} from './options';
import { useThemeChoice } from './useAppearance';

const cardProps = {
  className: SequenceCardStyle,
  variant: 'SurfaceVariant',
  direction: 'Column',
  gap: '400',
} as const;

function Display() {
  const { t } = useTranslation();
  const language = useLanguageChoice();
  const { choice, palettes, setChoice, setPalette } = useThemeChoice();
  const [pageZoom, setPageZoom] = useSetting(settingsAtom, 'pageZoom');
  const [monochromeMode, setMonochromeMode] = useSetting(settingsAtom, 'monochromeMode');
  const [twitterEmoji, setTwitterEmoji] = useSetting(settingsAtom, 'twitterEmoji');

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Phone.settings.theme_section')}</Text>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Common.language')}
          description={t('Common.language_hint')}
          after={
            <SettingsSelect
              label={t('Common.language')}
              value={language.choice}
              options={language.options}
              onChange={language.choose}
            />
          }
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Phone.settings.theme')}
          after={
            <SettingsSelect
              label={t('Phone.settings.theme')}
              value={choice}
              options={THEME_CHOICES.map((value) => ({ value, label: t(THEME_LABELS[value]) }))}
              onChange={setChoice}
            />
          }
        />
      </SequenceCard>
      {choice !== 'dark' && (
        <SequenceCard {...cardProps}>
          <SettingTile
            title={t('Pages.settings.light_colors')}
            after={
              <SettingsSelect
                label={t('Pages.settings.light_colors')}
                value={palettes.light}
                options={LIGHT_PALETTES.map(({ value, label }) => ({ value, label: t(label) }))}
                onChange={(value) => setPalette('light', value)}
              />
            }
          />
        </SequenceCard>
      )}
      {choice !== 'light' && (
        <SequenceCard {...cardProps}>
          <SettingTile
            title={t('Pages.settings.dark_colors')}
            after={
              <SettingsSelect
                label={t('Pages.settings.dark_colors')}
                value={palettes.dark}
                options={DARK_PALETTES.map(({ value, label }) => ({ value, label: t(label) }))}
                onChange={(value) => setPalette('dark', value)}
              />
            }
          />
        </SequenceCard>
      )}
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.text_size')}
          description={t('Pages.settings.text_size_hint')}
          after={
            <SettingsSelect
              label={t('Pages.settings.text_size')}
              value={String(pageZoom)}
              options={textSizes(pageZoom).map((size) => ({
                value: String(size),
                label: `${size}%`,
              }))}
              onChange={(size) => setPageZoom(Number(size))}
            />
          }
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.monochrome')}
          after={<Switch variant="Primary" value={monochromeMode} onChange={setMonochromeMode} />}
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.twemoji')}
          description={t('Pages.settings.twemoji_hint')}
          after={<Switch variant="Primary" value={twitterEmoji} onChange={setTwitterEmoji} />}
        />
      </SequenceCard>
    </Box>
  );
}

function CustomDateFormat({
  value,
  onChange,
}: {
  value: string;
  onChange: (format: string) => void;
}) {
  const { t } = useTranslation();
  const [format, setFormat] = useState(value);
  const changed = format.trim() !== '' && format !== value;

  const handleSubmit: FormEventHandler<HTMLFormElement> = (evt) => {
    evt.preventDefault();
    if (changed) onChange(format);
  };

  return (
    <Box as="form" onSubmit={handleSubmit} direction="Column" gap="200">
      <Box gap="200">
        <Box grow="Yes" direction="Column">
          <Input
            required
            aria-label={t('Pages.settings.date_format')}
            value={format}
            onChange={(evt) => setFormat(evt.currentTarget.value)}
            maxLength={16}
            autoComplete="off"
            variant="Surface"
            radii="300"
          />
        </Box>
        <Button size="400" variant="Primary" radii="300" disabled={!changed} type="submit">
          <Text size="B400">{t('Phone.settings.save')}</Text>
        </Button>
      </Box>
      <Text size="T200" priority="300">
        {t('Pages.settings.date_custom_hint')}
      </Text>
    </Box>
  );
}

function TimeAndDate() {
  const { t } = useTranslation();
  const [hour24Clock, setHour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [dateFormat, setDateFormat] = useSetting(settingsAtom, 'dateFormatString');
  const formats = useDateFormatItems();
  const [selected, setSelected] = useState(() =>
    formats.some((item) => item.format === dateFormat) ? dateFormat : ''
  );

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Pages.settings.time_section')}</Text>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Phone.settings.clock_24')}
          description={t('Phone.settings.clock_24_hint')}
          after={<Switch variant="Primary" value={hour24Clock} onChange={setHour24Clock} />}
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.date_format')}
          description={selected === '' ? dayjs().format(dateFormat) : undefined}
          after={
            <SettingsSelect<string>
              label={t('Pages.settings.date_format')}
              value={selected}
              options={formats.map(({ format }) => ({
                value: format,
                label:
                  format === ''
                    ? t('Pages.settings.date_custom')
                    : timeDayMonYear(Date.now(), format),
              }))}
              onChange={(format) => {
                setSelected(format);
                if (format !== '') setDateFormat(format);
              }}
            />
          }
        />
        {selected === '' && <CustomDateFormat value={dateFormat} onChange={setDateFormat} />}
      </SequenceCard>
    </Box>
  );
}

function MessageDisplay() {
  const { t } = useTranslation();
  const [layout, setLayout] = useSetting(settingsAtom, 'messageLayout');
  const [spacing, setSpacing] = useSetting(settingsAtom, 'messageSpacing');
  const [roleColors, setRoleColors] = useSetting(settingsAtom, 'roleNameColors');
  const [mediaAutoLoad, setMediaAutoLoad] = useSetting(settingsAtom, 'mediaAutoLoad');
  const [urlPreview, setUrlPreview] = useSetting(settingsAtom, 'urlPreview');
  const [encUrlPreview, setEncUrlPreview] = useSetting(settingsAtom, 'encUrlPreview');

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Phone.settings.messages_section')}</Text>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.layout')}
          after={
            <SettingsSelect
              label={t('Pages.settings.layout')}
              value={String(layout)}
              options={[MessageLayout.Modern, MessageLayout.Compact, MessageLayout.Bubble].map(
                (value) => ({ value: String(value), label: t(LAYOUT_LABELS[value]) })
              )}
              onChange={(value) => setLayout(Number(value) as MessageLayout)}
            />
          }
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.spacing')}
          after={
            <SettingsSelect
              label={t('Pages.settings.spacing')}
              value={spacing}
              options={SPACINGS.map((value) => ({ value, label: t(SPACING_LABELS[value]) }))}
              onChange={setSpacing}
            />
          }
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Phone.settings.media_auto')}
          description={t('Phone.settings.media_auto_hint')}
          after={<Switch variant="Primary" value={mediaAutoLoad} onChange={setMediaAutoLoad} />}
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Phone.settings.link_previews')}
          description={t('Phone.settings.link_previews_hint')}
          after={<Switch variant="Primary" value={urlPreview} onChange={setUrlPreview} />}
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.encrypted_previews')}
          description={t('Pages.settings.encrypted_previews_hint')}
          after={<Switch variant="Primary" value={encUrlPreview} onChange={setEncUrlPreview} />}
        />
      </SequenceCard>
      <SequenceCard {...cardProps}>
        <SettingTile
          title={t('Pages.settings.name_colors')}
          description={t('Pages.settings.name_colors_hint')}
          after={<Switch variant="Primary" value={roleColors} onChange={setRoleColors} />}
        />
      </SequenceCard>
    </Box>
  );
}

export function Appearance({ requestClose }: { requestClose: () => void }) {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('Phone.settings.appearance')} requestClose={requestClose}>
      <Display />
      <TimeAndDate />
      <MessageDisplay />
    </SettingsPage>
  );
}

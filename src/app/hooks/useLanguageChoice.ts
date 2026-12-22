import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getLanguageChoice,
  LANGUAGE_NAMES,
  storeLanguageChoice,
  SUPPORTED_LANGUAGES,
} from '../languages';

const DEVICE = 'device';

const LANGUAGES = [...SUPPORTED_LANGUAGES].sort((a, b) =>
  LANGUAGE_NAMES[a].localeCompare(LANGUAGE_NAMES[b], 'en')
);

/** The app's language on this device, and the choices both platforms' Appearance offers. */
export const useLanguageChoice = () => {
  const { t, i18n } = useTranslation();
  const [choice, setChoice] = useState(() => getLanguageChoice() ?? DEVICE);

  const choose = useCallback(
    (next: string) => {
      storeLanguageChoice(next === DEVICE ? undefined : next);
      setChoice(next);
      // Without a language, i18next looks at the stored choice and the device again.
      i18n.changeLanguage(next === DEVICE ? undefined : next);
    },
    [i18n]
  );

  return {
    choice,
    choose,
    options: [
      { value: DEVICE, label: t('Phone.settings.theme_system') },
      ...LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value] })),
    ],
  };
};

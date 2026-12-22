import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import Backend, { HttpBackendOptions } from 'i18next-http-backend';
import { initReactI18next } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/de';
import 'dayjs/locale/es';
import 'dayjs/locale/et';
import 'dayjs/locale/fr';
import 'dayjs/locale/it';
import 'dayjs/locale/ja';
import 'dayjs/locale/ko';
import 'dayjs/locale/pt-br';
import 'dayjs/locale/ru';
import 'dayjs/locale/zh-cn';
import { getLanguageChoice, SUPPORTED_LANGUAGES, toSupportedLanguage } from './languages';
import { trimTrailingSlash } from './utils/common';

const languageDetector = new LanguageDetector();
languageDetector.addDetector({ name: 'choice', lookup: getLanguageChoice });

i18n
  // i18next-http-backend
  // loads translations from your server
  // https://github.com/i18next/i18next-http-backend
  .use(Backend)
  // detect user language
  // learn more: https://github.com/i18next/i18next-browser-languageDetector
  .use(languageDetector)
  // pass the i18n instance to react-i18next.
  .use(initReactI18next)
  // init i18next
  // for all options read: https://www.i18next.com/overview/configuration-options
  .init<HttpBackendOptions>({
    debug: false,
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
    load: 'currentOnly',
    detection: {
      // Only a choice made in Settings is stored; otherwise the app follows the device.
      order: ['choice', 'navigator'],
      caches: [],
      convertDetectedLanguage: toSupportedLanguage,
    },
    backend: {
      loadPath: `${trimTrailingSlash(import.meta.env.BASE_URL)}/public/locales/{{lng}}.json`,
    },
  });

/**
 * dayjs names months and weekdays in the interface language, and the page says which language it
 * is in: screen readers pick a voice by it, and Chinese and Japanese share characters that each
 * draws differently.
 */
const syncLanguage = (lng: string | undefined) => {
  const language = toSupportedLanguage(lng ?? 'en');
  dayjs.locale(language.toLowerCase());
  document.documentElement.lang = language;
};
i18n.on('languageChanged', syncLanguage);
syncLanguage(i18n.language);

export default i18n;

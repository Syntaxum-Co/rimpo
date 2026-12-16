import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import Backend, { HttpBackendOptions } from 'i18next-http-backend';
import { initReactI18next } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/de';
import 'dayjs/locale/pt-br';
import { trimTrailingSlash } from './utils/common';

/** Locales with a file in public/locales. */
const SUPPORTED_LANGUAGES = ['en', 'de', 'pt-BR'];

/** Maps a browser language (pt, pt-PT, de-AT…) to one of the supported files. */
const toSupportedLanguage = (lng: string): string => {
  const base = lng.split('-')[0].toLowerCase();
  if (base === 'pt') return 'pt-BR';
  return SUPPORTED_LANGUAGES.includes(base) ? base : 'en';
};

i18n
  // i18next-http-backend
  // loads translations from your server
  // https://github.com/i18next/i18next-http-backend
  .use(Backend)
  // detect user language
  // learn more: https://github.com/i18next/i18next-browser-languageDetector
  .use(LanguageDetector)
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
      convertDetectedLanguage: toSupportedLanguage,
    },
    backend: {
      loadPath: `${trimTrailingSlash(import.meta.env.BASE_URL)}/public/locales/{{lng}}.json`,
    },
  });

/** dayjs names months and weekdays in the interface language. */
const DAYJS_LOCALES: Record<string, string> = { en: 'en', de: 'de', 'pt-BR': 'pt-br' };
const syncDayjsLocale = (lng: string | undefined) => {
  dayjs.locale(DAYJS_LOCALES[toSupportedLanguage(lng ?? 'en')] ?? 'en');
};
i18n.on('languageChanged', syncDayjsLocale);
syncDayjsLocale(i18n.language);

export default i18n;

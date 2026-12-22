/** Locales with a file in public/locales. English is the source and the fallback. */
export const SUPPORTED_LANGUAGES = [
  'en',
  'de',
  'es',
  'et',
  'fr',
  'it',
  'ja',
  'ko',
  'pt-BR',
  'ru',
  'zh-CN',
];

/** Languages whose only file is a regional one. */
const REGIONAL: Record<string, string> = { pt: 'pt-BR', zh: 'zh-CN' };

/** Maps a browser language (pt, pt-PT, de-AT, zh-Hans…) to one of the supported files. */
export const toSupportedLanguage = (lng: string): string => {
  const base = lng.split(/[-_]/)[0].toLowerCase();
  const file = REGIONAL[base] ?? base;
  return SUPPORTED_LANGUAGES.includes(file) ? file : 'en';
};

/** Each language by its own name, so its readers find it whatever the app is in. */
export const LANGUAGE_NAMES: Record<string, string> = {
  de: 'Deutsch',
  en: 'English',
  es: 'Español',
  et: 'Eesti',
  fr: 'Français',
  it: 'Italiano',
  ja: '日本語',
  ko: '한국어',
  'pt-BR': 'Português (Brasil)',
  ru: 'Русский',
  'zh-CN': '简体中文',
};

const CHOICE_KEY = 'rimpo.language';

/** The language picked in Settings on this device; none follows the device's own. */
export const getLanguageChoice = (): string | undefined => {
  try {
    const choice = localStorage.getItem(CHOICE_KEY);
    return choice && SUPPORTED_LANGUAGES.includes(choice) ? choice : undefined;
  } catch {
    return undefined;
  }
};

export const storeLanguageChoice = (choice: string | undefined): void => {
  if (choice) localStorage.setItem(CHOICE_KEY, choice);
  else localStorage.removeItem(CHOICE_KEY);
};

/** Empties localStorage at sign-out; the app stays in the language picked on this device. */
export const clearLocalStorage = (): void => {
  const choice = getLanguageChoice();
  localStorage.clear();
  storeLanguageChoice(choice);
};

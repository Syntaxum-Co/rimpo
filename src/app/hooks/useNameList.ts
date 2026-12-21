import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// Newer than the project's `lib` target; every supported browser has it.
type ListFormatConstructor = new (locale: string) => { format: (items: string[]) => string };

/** Names as a sentence fragment in the app's language: "Ana, Bob and 3 others". */
export const useNameList = (): ((names: string[], max?: number) => string) => {
  const { t, i18n } = useTranslation();
  return useCallback(
    (names, max = 3) => {
      const shown = names.length > max ? names.slice(0, max - 1) : names;
      const rest = names.length - shown.length;
      const items = rest > 0 ? [...shown, t('Room.names.others', { count: rest })] : shown;
      const { ListFormat } = Intl as typeof Intl & { ListFormat?: ListFormatConstructor };
      return ListFormat ? new ListFormat(i18n.language).format(items) : items.join(', ');
    },
    [t, i18n.language]
  );
};

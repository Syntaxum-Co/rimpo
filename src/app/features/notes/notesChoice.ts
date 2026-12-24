import { useTranslation } from 'react-i18next';

/** Stands for the conversation with oneself in a list of rooms, whether or not their room exists yet. */
export const NOTES_CHOICE = 'notes';

/** Whether that conversation, always first in a list of rooms, matches what is searched for. */
export const useNotesChoice = (query: string): boolean => {
  const { t } = useTranslation();
  return t('SelfChat.title').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
};

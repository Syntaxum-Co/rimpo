import { useTranslation } from 'react-i18next';

/** Stands for the notes in a list of rooms, whether or not their room exists yet. */
export const NOTES_CHOICE = 'notes';

/** Whether Notes, always first in a list of rooms, matches what is searched for. */
export const useNotesChoice = (query: string): boolean => {
  const { t } = useTranslation();
  return t('Notes.title').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
};

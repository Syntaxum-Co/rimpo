import { useCallback } from 'react';
import { selectFile } from '../utils/dom';

export const useFilePicker = <M extends boolean | undefined = undefined>(
  onSelect: (file: M extends true ? File[] : File) => void,
  multiple?: M
) =>
  useCallback(
    async (accept: string, capture?: 'user' | 'environment') => {
      const file = await selectFile(accept, multiple, capture);
      if (!file) return;
      onSelect(file);
    },
    [multiple, onSelect]
  );

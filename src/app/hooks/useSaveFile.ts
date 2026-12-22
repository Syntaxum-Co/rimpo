import { useCallback } from 'react';
import { saveFile } from '../utils/saveFile';
import { AsyncStatus, useAsyncCallback } from './useAsyncCallback';

/** Saves the file that `load` gives, for a Download button that shows its progress and fault. */
export const useSaveFile = (load: () => Promise<Blob> | Blob, name: string) => {
  const [state, save] = useAsyncCallback(
    useCallback(async () => saveFile(await load(), name), [load, name])
  );
  return {
    // The fault is in `failed`; nobody waits for the promise.
    save: () => {
      save().catch(() => undefined);
    },
    saving: state.status === AsyncStatus.Loading,
    failed: state.status === AsyncStatus.Error,
  };
};

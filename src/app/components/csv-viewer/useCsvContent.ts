import { useCallback, useEffect, useState } from 'react';
import type { CsvContent, CsvFault } from './csv';

export type CsvState = CsvContent | CsvFault | 'loading' | 'failed';

/** Reads the file in a worker of its own, on this device. The worker ends with the viewer.
 * Without a file, it was too large to fetch. */
export const useCsvContent = (file?: Blob): [CsvState, () => void] => {
  const [state, setState] = useState<CsvState>(file ? 'loading' : 'too_large');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!file) {
      setState('too_large');
      return undefined;
    }
    setState('loading');
    const worker = new Worker(new URL('./csv.worker.ts', import.meta.url), { type: 'module' });
    const finish = (result?: CsvContent | CsvFault) => {
      setState(result ?? 'failed');
      worker.terminate();
    };
    worker.onmessage = (event: MessageEvent<CsvContent | CsvFault | undefined>) =>
      finish(event.data);
    worker.onerror = () => finish();
    worker.postMessage(file);
    return () => worker.terminate();
  }, [file, attempt]);

  return [state, useCallback(() => setAttempt((count) => count + 1), [])];
};

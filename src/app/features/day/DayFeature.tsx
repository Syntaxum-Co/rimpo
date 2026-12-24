import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMatrixClient } from '../../hooks/useMatrixClient';

/**
 * Keeps the pages and appointments already read up to date with the person's other devices, and
 * saves the pages written here, whatever screen is open.
 */
export function DayFeature() {
  const mx = useMatrixClient();
  const client = useQueryClient();
  useEffect(() => {
    let over = false;
    let stop: (() => void) | undefined;
    // Not needed to open the app.
    Promise.all([import('./personalMessages'), import('./openNotes')])
      .then(([{ watchPersonal }, { watchNotes }]) => {
        if (over) return;
        const stops = [watchPersonal(mx, client), watchNotes(mx, client)];
        stop = () => stops.forEach((each) => each());
      })
      .catch(() => undefined);
    return () => {
      over = true;
      stop?.();
    };
  }, [mx, client]);
  return null;
}

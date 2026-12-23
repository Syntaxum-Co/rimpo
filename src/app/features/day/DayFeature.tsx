import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { watchPersonal } from './personalMessages';

/** Keeps the pages and appointments already read up to date with the person's other devices. */
export function DayFeature() {
  const mx = useMatrixClient();
  const client = useQueryClient();
  useEffect(() => watchPersonal(mx, client), [mx, client]);
  return null;
}

import { useEffect, useState } from 'react';
import { useMatrixClient } from './useMatrixClient';
import { watchAccountData } from './accountDataWatch';

export function useAccountData(eventType: string) {
  const mx = useMatrixClient();
  const [event, setEvent] = useState(() => mx.getAccountData(eventType));

  useEffect(() => watchAccountData(mx, eventType, setEvent), [mx, eventType]);

  return event;
}

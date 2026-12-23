import { useCallback, useMemo } from 'react';
import { ClientEvent, MatrixClient, MatrixEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useAccountData } from '../../../hooks/useAccountData';
import {
  changeTemplates,
  hasChange,
  isNewerTemplates,
  parseTemplates,
  TemplateChange,
  TEMPLATES_EVENT,
} from './templateList';

/** How long another device may still overwrite the list without having seen a change made here. */
const SETTLE_MS = 15_000;

// Each write replaces the whole list, so they go one after another on top of the last result.
let lastWrite: Promise<unknown> = Promise.resolve();

const write = (mx: MatrixClient, change: TemplateChange): Promise<void> => {
  const next = lastWrite.then(async () => {
    const current = mx.getAccountData(TEMPLATES_EVENT as any)?.getContent();
    // Resolves once the change came back over sync, so the next write reads it.
    await mx.setAccountData(TEMPLATES_EVENT as any, changeTemplates(current, change) as any);
  });
  lastWrite = next.catch(() => undefined);
  return next;
};

/**
 * Two devices that write at the same moment each send a whole list, and the last one stays. For
 * a short time after a change, a list that arrives without it gets it again, once.
 */
const keepChange = (mx: MatrixClient, change: TemplateChange) => {
  const onAccountData = (event: MatrixEvent) => {
    if (event.getType() !== TEMPLATES_EVENT || hasChange(event.getContent(), change)) return;
    mx.removeListener(ClientEvent.AccountData, onAccountData);
    write(mx, change).catch(() => undefined);
  };
  mx.on(ClientEvent.AccountData, onAccountData);
  setTimeout(() => mx.removeListener(ClientEvent.AccountData, onAccountData), SETTLE_MS);
};

export const useTemplates = () => {
  const mx = useMatrixClient();
  const event = useAccountData(TEMPLATES_EVENT);
  const content = event?.getContent();
  const items = useMemo(() => parseTemplates(content), [content]);
  const apply = useCallback(
    async (change: TemplateChange) => {
      await write(mx, change);
      keepChange(mx, change);
    },
    [mx]
  );
  return { items, newer: isNewerTemplates(content), apply };
};

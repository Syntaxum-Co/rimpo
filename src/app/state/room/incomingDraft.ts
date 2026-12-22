import { atom } from 'jotai';

/**
 * Text and files on their way into a room's composer. The composer takes them once and clears
 * this. In memory only.
 */
export type IncomingDraft = { roomId: string; text?: string; files?: File[] };
export const incomingDraftAtom = atom<IncomingDraft | undefined>(undefined);

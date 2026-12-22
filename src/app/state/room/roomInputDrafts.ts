import { atom } from 'jotai';
import { atomFamily } from 'jotai/utils';
import { Descendant } from 'slate';
import { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import { IEventRelation } from 'matrix-js-sdk';
import { createUploadAtomFamily } from '../upload';
import { TUploadContent } from '../../utils/matrix';
import { createListAtom } from '../list';
import { readStoredDraft, readStoredDraftKeys } from './draftStorage';

export type TUploadMetadata = {
  markedAsSpoiler: boolean;
};

export type TUploadItem = {
  file: TUploadContent;
  originalFile: TUploadContent;
  metadata: TUploadMetadata;
  encInfo: EncryptedAttachmentInfo | undefined;
};

export type TUploadListAtom = ReturnType<typeof createListAtom<TUploadItem>>;

export const roomIdToUploadItemsAtomFamily = atomFamily<string, TUploadListAtom>(createListAtom);

export const roomUploadAtomFamily = createUploadAtomFamily();

export type RoomIdToMsgAction =
  | {
      type: 'PUT';
      roomId: string;
      msg: Descendant[];
    }
  | {
      type: 'DELETE';
      roomId: string;
    };

const createMsgDraftAtom = (draftKey: string) => atom<Descendant[]>(readStoredDraft(draftKey));
export type TMsgDraftAtom = ReturnType<typeof createMsgDraftAtom>;
export const roomIdToMsgDraftAtomFamily = atomFamily<string, TMsgDraftAtom>(createMsgDraftAtom);

const draftKeysBaseAtom = atom<ReadonlySet<string> | undefined>(undefined);
/**
 * The composers with unsent text (see `getComposerDraftKey`), encrypted rooms included. Room
 * lists can mark a room with `useAtomValue(composerDraftKeysAtom).has(roomId)`.
 */
export const composerDraftKeysAtom = atom(
  (get): ReadonlySet<string> => get(draftKeysBaseAtom) ?? new Set(readStoredDraftKeys()),
  (get, set, draftKey: string, hasDraft: boolean) => {
    const keys = get(composerDraftKeysAtom);
    if (keys.has(draftKey) === hasDraft) return;
    const next = new Set(keys);
    if (hasDraft) next.add(draftKey);
    else next.delete(draftKey);
    set(draftKeysBaseAtom, next);
  }
);

export type IReplyDraft = {
  userId: string;
  eventId: string;
  body: string;
  formattedBody?: string | undefined;
  relation?: IEventRelation | undefined;
};
const createReplyDraftAtom = () => atom<IReplyDraft | undefined>(undefined);
export type TReplyDraftAtom = ReturnType<typeof createReplyDraftAtom>;
export const roomIdToReplyDraftAtomFamily = atomFamily<string, TReplyDraftAtom>(() =>
  createReplyDraftAtom()
);

/** Drafts of a thread composer are kept apart from the room composer of the same room. */
export const getComposerDraftKey = (roomId: string, threadRootId?: string): string =>
  threadRootId ? `${roomId}|thread|${threadRootId}` : roomId;

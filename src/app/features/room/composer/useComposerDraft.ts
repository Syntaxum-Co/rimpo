import { useCallback, useEffect, useRef } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { Descendant, Editor, Transforms } from 'slate';
import { Room } from 'matrix-js-sdk';
import { isEmptyEditor, resetEditor, resetEditorHistory } from '../../../components/editor';
import {
  composerDraftKeysAtom,
  roomIdToMsgDraftAtomFamily,
} from '../../../state/room/roomInputDrafts';
import { writeStoredDraft } from '../../../state/room/draftStorage';

const SAVE_DELAY_MS = 400;

/**
 * Puts the composer's unsent text back when it opens and keeps it while it is written: in
 * memory for every room, and across reloads for rooms without encryption (see draftStorage).
 * Returns the handler for the editor's changes.
 */
export const useComposerDraft = (room: Room, editor: Editor, draftKey: string): (() => void) => {
  const [msgDraft, setMsgDraft] = useAtom(roomIdToMsgDraftAtomFamily(draftKey));
  const setDraftKey = useSetAtom(composerDraftKeysAtom);
  const initialDraft = useRef(msgDraft);
  initialDraft.current = msgDraft;
  const timer = useRef<number>();

  const save = useCallback((): Descendant[] => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const content: Descendant[] | undefined = isEmptyEditor(editor)
      ? undefined
      : JSON.parse(JSON.stringify(editor.children));
    writeStoredDraft(draftKey, room.hasEncryptionStateEvent() ? undefined : content);
    setDraftKey(draftKey, !!content);
    return content ?? [];
  }, [room, editor, draftKey, setDraftKey]);

  useEffect(() => {
    // Only when the composer opens: later changes of the draft come from this same editor.
    Transforms.insertFragment(editor, initialDraft.current);
    const flush = () => {
      if (timer.current !== undefined) save();
    };
    // Reloads, closed tabs, and Android apps sent to the background.
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
      setMsgDraft(save());
      resetEditor(editor);
      resetEditorHistory(editor);
    };
  }, [editor, save, setMsgDraft]);

  return useCallback(() => {
    window.clearTimeout(timer.current);
    // Sent or deleted: nothing may come back.
    if (isEmptyEditor(editor)) save();
    else timer.current = window.setTimeout(save, SAVE_DELAY_MS);
  }, [editor, save]);
};

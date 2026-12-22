import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../../../hooks/useAlive';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaConfig } from '../../../../hooks/useMediaConfig';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useSelectedRoom } from '../../../../hooks/router/useSelectedRoom';
import { RoomChoice } from '../../../../features/room/forward/RoomChoice';
import * as css from '../../../../features/room/forward/ForwardPicker.css';
import {
  dropShare,
  readSharedFile,
  Share,
  SharedFileTooLarge,
  SHARE_EVENT,
  takeShare,
} from '../../../../plugins/android/share';
import { incomingDraftAtom } from '../../../../state/room/incomingDraft';
import { bytesToSize } from '../../../../utils/common';
import { afterLayersClose } from '../chrome/useBackLayer';
import { BottomSheet } from '../chrome';

// For a server that does not say how large a file it accepts.
const DEFAULT_MAX_BYTES = 100 * 1024 * 1024;

type SharePickerProps = {
  share: Share;
  onPlace: (roomId: string, files: File[]) => void;
};
function SharePicker({ share, onPlace }: SharePickerProps) {
  const { t } = useTranslation();
  const alive = useAlive();
  const maxBytes = useMediaConfig()['m.upload.size'] || DEFAULT_MAX_BYTES;
  const [selectedId, setSelectedId] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tooLarge, setTooLarge] = useState<ReadonlySet<number>>(
    () => new Set(share.files.flatMap(({ size }, index) => (size > maxBytes ? [index] : [])))
  );
  const nothingLeft = !share.text && tooLarge.size === share.files.length;
  const preview = [share.text, share.files.map(({ name }) => name).join(', ')]
    .filter(Boolean)
    .join('\n');

  const submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!selectedId || preparing || nothingLeft) return;
    setPreparing(true);
    setFailed(false);
    const files: File[] = [];
    try {
      for (let index = 0; index < share.files.length; index += 1) {
        if (!tooLarge.has(index)) {
          try {
            // eslint-disable-next-line no-await-in-loop
            files.push(await readSharedFile(share, index, maxBytes));
          } catch (error) {
            // The other app did not say its size: tell the person before going on without it.
            if (error instanceof SharedFileTooLarge && alive()) {
              setTooLarge(new Set([...tooLarge, index]));
              return;
            }
            throw error;
          }
          // Closed, or replaced by something shared later.
          if (!alive()) return;
        }
      }
      onPlace(selectedId, files);
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setPreparing(false);
    }
  };

  return (
    <form className={css.Picker} onSubmit={submit}>
      <p className={css.Preview} style={{ whiteSpace: 'pre-line' }}>
        {preview}
      </p>
      <RoomChoice label={t('Phone.share.list')} selectedId={selectedId} onSelect={setSelectedId} />
      <div className={css.Footer}>
        {tooLarge.size > 0 && (
          <p className={css.Warning} role="alert">
            {t('Phone.share.too_large', {
              name: [...tooLarge].map((index) => share.files[index].name).join(', '),
              limit: bytesToSize(maxBytes),
            })}
          </p>
        )}
        {failed && (
          <p className={css.Failed} role="alert">
            {t('Phone.share.failed')}
          </p>
        )}
        <button
          type="submit"
          className={css.Send}
          disabled={!selectedId || preparing || nothingLeft}
        >
          {preparing ? t('Phone.share.preparing') : t('Phone.share.continue')}
        </button>
      </div>
    </form>
  );
}

/**
 * On Android: asks which conversation gets what another app shared, and opens it with the text
 * and files in its composer. Nothing is sent until the person sends it there.
 */
export function ShareSheet() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { navigateRoom } = useRoomNavigate();
  const openRoomId = useSelectedRoom();
  const setIncoming = useSetAtom(incomingDraftAtom);
  const [share, setShare] = useState<Share>();
  // Keeps the list while the sheet slides out.
  const [shown, setShown] = useState<Share>();

  useEffect(() => {
    let current = true;
    const take = async () => {
      const taken = await takeShare();
      if (!current || !taken) return;
      if (taken.room && mx.getRoom(taken.room)) {
        // The tap on the notification opens the room by itself (OPEN_ROOM_EVENT).
        setIncoming({ roomId: taken.room, text: taken.text });
        dropShare(taken.id);
        return;
      }
      setShare(taken);
      setShown(taken);
    };
    take();
    window.addEventListener(SHARE_EVENT, take);
    return () => {
      current = false;
      window.removeEventListener(SHARE_EVENT, take);
    };
  }, [mx, setIncoming]);

  const close = useCallback(() => {
    if (share) dropShare(share.id);
    setShare(undefined);
  }, [share]);

  const place = (roomId: string, files: File[]) => {
    setIncoming({ roomId, text: share?.text, files });
    close();
    afterLayersClose(() => navigateRoom(roomId, undefined, { replace: roomId === openRoomId }));
  };

  return (
    <BottomSheet open={!!share} onClose={close} title={t('Phone.share.title')}>
      {shown && <SharePicker key={shown.id} share={shown} onPlace={place} />}
    </BottomSheet>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { Icon, Spinner } from 'folds';
import classNames from 'classnames';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useAlive } from '../../../../hooks/useAlive';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaConfig } from '../../../../hooks/useMediaConfig';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useSelectedRoom } from '../../../../hooks/router/useSelectedRoom';
import { NotesFace } from '../../../../features/notes/NotesFace';
import { NOTES_CHOICE, useNotesChoice } from '../../../../features/notes/notesChoice';
import { useNotesRoom } from '../../../../features/notes/useNotes';
import { useRoomChoices } from '../../../../features/room/forward/RoomChoice';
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
import { BottomSheet, ListRow } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { RoomRowAvatar } from '../chrome/RoomRowAvatar';
import { searchForm, searchInput } from '../create/create.css';
import { useRoomLabel } from '../hooks/useRoomLabel';
import * as css from './share.css';

// For a server that does not say how large a file it accepts.
const DEFAULT_MAX_BYTES = 100 * 1024 * 1024;

const fileIcon = (mime: string) => {
  if (mime.startsWith('image/')) return Icons.Photo;
  if (mime.startsWith('video/')) return Icons.VideoCamera;
  if (mime.startsWith('audio/')) return Icons.VolumeHigh;
  return Icons.File;
};

type SharedContentProps = { share: Share; tooLarge: ReadonlySet<number>; maxBytes: number };
/** What was shared. A file the server would refuse says so on its own row. */
function SharedContent({ share, tooLarge, maxBytes }: SharedContentProps) {
  const { t } = useTranslation();
  return (
    <div className={css.content}>
      {share.text && (
        <ListRow
          height={56}
          leading={
            <span className={css.kind}>
              <Icon size="200" src={/https?:\/\//.test(share.text) ? Icons.Link : Icons.Message} />
            </span>
          }
          title={<span className={css.text}>{share.text}</span>}
        />
      )}
      {share.files.map(({ name, mime, size }, index) => {
        const out = tooLarge.has(index);
        const known = size >= 0 ? bytesToSize(size) : undefined;
        return (
          <ListRow
            // The list never changes while it is shown.
            // eslint-disable-next-line react/no-array-index-key
            key={index}
            height={56}
            leading={
              <span className={classNames(css.kind, out && css.kindOut)}>
                <Icon size="200" src={fileIcon(mime)} />
              </span>
            }
            title={name}
            subtitle={
              out ? (
                <span className={css.problem} role="alert">
                  {t('Phone.share.too_large', {
                    // The number and its unit stay on one line.
                    limit: bytesToSize(maxBytes).replace(' ', '\u00a0'),
                  })}
                </span>
              ) : (
                known
              )
            }
          />
        );
      })}
    </div>
  );
}

type SharePickerProps = {
  share: Share;
  onPlace: (roomId: string, files: File[]) => void;
};
function SharePicker({ share, onPlace }: SharePickerProps) {
  const { t } = useTranslation();
  const alive = useAlive();
  const roomLabel = useRoomLabel();
  const maxBytes = useMediaConfig()['m.upload.size'] || DEFAULT_MAX_BYTES;
  const [query, setQuery] = useState('');
  const rooms = useRoomChoices(query).filter((room) => room.maySendMessage());
  const notes = useNotesChoice(query);
  const notesRoom = useNotesRoom();
  const [preparing, setPreparing] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [tooLarge, setTooLarge] = useState<ReadonlySet<number>>(
    () => new Set(share.files.flatMap(({ size }, index) => (size > maxBytes ? [index] : [])))
  );
  const nothingLeft = !share.text && tooLarge.size === share.files.length;

  const choose = async (roomId: string) => {
    if (preparing) return;
    setPreparing(roomId);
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
      const placeId = roomId === NOTES_CHOICE ? await notesRoom() : roomId;
      if (alive()) onPlace(placeId, files);
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setPreparing(undefined);
    }
  };

  return (
    <>
      <SharedContent share={share} tooLarge={tooLarge} maxBytes={maxBytes} />
      {failed && (
        <p className={css.failed} role="alert">
          {t('Phone.share.failed')}
        </p>
      )}
      {!nothingLeft && (
        <section aria-label={t('Phone.share.list')}>
          <h3 className={css.heading}>{t('Phone.share.list')}</h3>
          <p className={css.hint}>{t('Phone.share.hint')}</p>
          <form
            role="search"
            className={classNames(searchForm, css.search)}
            onSubmit={(event) => event.preventDefault()}
          >
            <Icon size="100" src={Icons.Search} />
            <input
              type="search"
              className={searchInput}
              aria-label={t('Room.forward.search')}
              placeholder={t('Room.forward.search')}
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </form>
          <div className={css.rooms} aria-busy={!!preparing}>
            {notes && (
              <ListRow
                height={56}
                leading={
                  <PhoneAvatar size={32} shape="circle">
                    <NotesFace />
                  </PhoneAvatar>
                }
                title={t('SelfChat.title')}
                subtitle={
                  preparing === NOTES_CHOICE ? t('Phone.share.preparing') : t('SelfChat.only_you')
                }
                trailing={
                  preparing === NOTES_CHOICE ? (
                    <Spinner variant="Secondary" size="100" />
                  ) : undefined
                }
                onClick={() => choose(NOTES_CHOICE)}
              />
            )}
            {rooms.map((room) => (
              <ListRow
                key={room.roomId}
                height={56}
                leading={<RoomRowAvatar roomId={room.roomId} size={32} />}
                title={roomLabel(room.roomId)}
                subtitle={preparing === room.roomId ? t('Phone.share.preparing') : undefined}
                trailing={
                  preparing === room.roomId ? <Spinner variant="Secondary" size="100" /> : undefined
                }
                onClick={() => choose(room.roomId)}
              />
            ))}
            {rooms.length === 0 && !notes && <p className={css.none}>{t('Room.forward.none')}</p>}
          </div>
        </section>
      )}
    </>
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

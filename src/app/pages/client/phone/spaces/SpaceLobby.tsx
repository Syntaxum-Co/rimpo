import React, { useState } from 'react';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useSpace } from '../../../../hooks/useSpace';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useFetchSpaceHierarchyLevel } from '../../../../hooks/useSpaceHierarchy';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { MSpaceChildContent, StateEvent } from '../../../../../types/matrix/room';
import { getCanonicalAliasOrRoomId, getMxIdServer, mxcUrlToHttp } from '../../../../utils/matrix';
import { getRoomAvatarUrl, getStateEvent } from '../../../../utils/room';
import { getSpaceLobbyPath, getSpaceRoomPath } from '../../../pathUtils';
import { EmptyState, FormScreen, ListRow, Notice, Section, SkeletonRows } from '../chrome';
import { PhoneAvatar, TintedInitials } from '../chrome/PhoneAvatar';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { failureKey, LobbyRow, lobbyRows } from '../data/native';
import { tonalButton } from '../settings/settings.css';
import { actionList, actionListItem, actionListRow } from '../chrome/chrome.css';
import * as css from './spaces.css';
import { PhoneRoomAvatar } from '../chrome/MediaAvatar';

type ChildProps = {
  row: LobbyRow;
  avatarUrl?: string;
  via: string[];
  onOpen: (row: LobbyRow) => void;
  onError: (message: string) => void;
};

/** A room or subspace of the space, with Join (Cinny's lobby join) or Open beside it. */
function LobbyChild({ row, avatarUrl, via, onOpen, onError }: ChildProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const [joining, setJoining] = useState(false);
  const src = avatarUrl
    ? mxcUrlToHttp(mx, avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;

  const join = () => {
    if (joining) return;
    setJoining(true);
    // The row turns into Open once the room is in the room list.
    mx.joinRoom(row.roomId, { viaServers: via }).catch((failure) => {
      setJoining(false);
      onError(t(failureKey(failure)));
    });
  };

  let subtitle = t('Phone.room.members', { count: row.members });
  if (row.space) subtitle = `${t('Phone.spaces.space')} · ${subtitle}`;

  return (
    <li className={actionListItem}>
      <div className={actionListRow}>
        <ListRow
          height={72}
          leading={
            <PhoneAvatar size={48} shape="square">
              <PhoneRoomAvatar
                roomId={row.roomId}
                src={src}
                renderFallback={() => <TintedInitials id={row.roomId} name={row.name} />}
              />
            </PhoneAvatar>
          }
          title={row.name}
          subtitle={row.topic ?? subtitle}
        />
      </div>
      {row.joined ? (
        <button
          type="button"
          className={tonalButton}
          aria-label={t('Phone.lobby.open_named', { name: row.name })}
          onClick={() => onOpen(row)}
        >
          {t('Phone.join.open')}
        </button>
      ) : (
        <button
          type="button"
          className={tonalButton}
          aria-label={t('Phone.lobby.join_named', { name: row.name })}
          aria-disabled={joining || undefined}
          onClick={join}
        >
          {joining ? t('Phone.join.joining') : t('Phone.join.submit')}
        </button>
      )}
    </li>
  );
}

/**
 * A space's lobby: its picture and topic, then its rooms and subspaces from the server's
 * hierarchy, each joinable in place, as Cinny's lobby without its desktop editing tools.
 */
export function SpaceLobby() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const space = useSpace();
  const name = useRoomName(space);
  const topic = useRoomTopic(space);
  const back = usePhoneBack();
  const allRooms = useAtomValue(allRoomsAtom);
  const { fetching, error, rooms } = useFetchSpaceHierarchyLevel(space.roomId, true);
  const [joinError, setJoinError] = useState<string>();

  const rows = lobbyRows(space.roomId, rooms.values(), (roomId) => allRooms.includes(roomId));
  const spaceIdOrAlias = getCanonicalAliasOrRoomId(mx, space.roomId);
  const ownServer = getMxIdServer(mx.getSafeUserId());

  const viaOf = (roomId: string): string[] => {
    const content = getStateEvent(
      space,
      StateEvent.SpaceChild,
      roomId
    )?.getContent<MSpaceChildContent>();
    if (Array.isArray(content?.via) && content.via.length > 0) return content.via;
    return ownServer ? [ownServer] : [];
  };

  const open = (row: LobbyRow) => {
    const idOrAlias = getCanonicalAliasOrRoomId(mx, row.roomId);
    navigate(
      row.space ? getSpaceLobbyPath(idOrAlias) : getSpaceRoomPath(spaceIdOrAlias, idOrAlias)
    );
  };

  return (
    <FormScreen title={name} onBack={back}>
      <div className={css.lobbyHeader}>
        <PhoneAvatar size={64} shape="square">
          <PhoneRoomAvatar
            roomId={space.roomId}
            src={getRoomAvatarUrl(mx, space, 96, authenticated)}
            alt={name}
            renderFallback={() => <TintedInitials id={space.roomId} name={name} />}
          />
        </PhoneAvatar>
        <span className={css.lobbyMeta}>
          {t('Phone.room.members', { count: space.getJoinedMemberCount() })}
        </span>
        {topic && <p className={css.lobbyTopic}>{topic}</p>}
      </div>
      <Section title={t('Phone.lobby.rooms')}>
        {joinError && <Notice>{joinError}</Notice>}
        {error && rows.length === 0 && <Notice>{t('Phone.lobby.error')}</Notice>}
        {fetching && rows.length === 0 && <SkeletonRows count={3} avatar="room" />}
        {!fetching && !error && rows.length === 0 && (
          <EmptyState
            icon={Icons.Hash}
            title={t('Phone.lobby.empty_title')}
            text={t('Phone.lobby.empty_text')}
          />
        )}
        {rows.length > 0 && (
          <ul className={actionList} aria-label={t('Phone.lobby.rooms')}>
            {rows.map((row) => (
              <LobbyChild
                key={row.roomId}
                row={row}
                avatarUrl={rooms.get(row.roomId)?.avatar_url}
                via={viaOf(row.roomId)}
                onOpen={open}
                onError={setJoinError}
              />
            ))}
          </ul>
        )}
      </Section>
    </FormScreen>
  );
}

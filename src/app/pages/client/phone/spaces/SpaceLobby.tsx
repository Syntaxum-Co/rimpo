import React, { useCallback, useState } from 'react';
import { EventType } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useJoinMode } from '../../../../hooks/useJoinMode';
import { joinOrAsk } from '../../../../utils/joinOrAsk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useSpace } from '../../../../hooks/useSpace';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useFetchSpaceHierarchyLevel } from '../../../../hooks/useSpaceHierarchy';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { MSpaceChildContent, StateEvent } from '../../../../../types/matrix/room';
import { getCanonicalAliasOrRoomId, getMxIdServer, mxcUrlToHttp } from '../../../../utils/matrix';
import { getRoomAvatarUrl, getStateEvent } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { RoomAvatar, TintedInitials } from '../../../../components/room-avatar';
import {
  getHomeCreatePath,
  getHomePath,
  getSpaceLobbyPath,
  getSpaceRoomPath,
} from '../../../pathUtils';
import {
  EmptyState,
  FormScreen,
  ListRow,
  Notice,
  Section,
  SkeletonRows,
  TextEditSheet,
  ValueRow,
  ConfirmSheet,
} from '../chrome';
import { RowIcon } from '../settings/common';
import { InviteSheet } from '../room/InviteSheet';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { failureKey, LobbyRow, lobbyRows } from '../data/native';
import { tonalButton } from '../settings/settings.css';
import { actionList, actionListItem, actionListRow } from '../chrome/chrome.css';
import * as css from './spaces.css';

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
  const [asked, setAsked] = useState(false);
  const mode = useJoinMode(row.roomId, row.joinRule);
  const waiting = mode === 'asked';
  const src = avatarUrl
    ? mxcUrlToHttp(mx, avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;

  const join = () => {
    if (joining) return;
    setJoining(true);
    // The row turns into Open once the room is in the room list.
    joinOrAsk(mx, row.roomId, { viaServers: via, joinRule: row.joinRule }).then(
      (result) => {
        if (result === 'asked') setAsked(true);
      },
      (failure) => {
        setJoining(false);
        onError(t(failureKey(failure)));
      }
    );
  };

  let subtitle = t('Phone.room.members', { count: row.members });
  if (asked || waiting) subtitle = t('Pages.lobby.asked_short');
  else if (row.space) subtitle = `${t('Phone.spaces.space')} · ${subtitle}`;

  return (
    <li className={actionListItem}>
      <div className={actionListRow}>
        <ListRow
          height={72}
          leading={
            <PhoneAvatar size={48} shape="square">
              <RoomAvatar
                roomId={row.roomId}
                src={src}
                renderFallback={() => <TintedInitials id={row.roomId} name={row.name} />}
              />
            </PhoneAvatar>
          }
          title={row.name}
          subtitle={asked || waiting ? subtitle : row.topic ?? subtitle}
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
        !asked &&
        !waiting && (
          <button
            type="button"
            className={tonalButton}
            aria-label={t(mode === 'ask' ? 'Pages.lobby.ask_named' : 'Phone.lobby.join_named', {
              name: row.name,
            })}
            aria-disabled={joining || undefined}
            onClick={join}
          >
            {joining
              ? t('Phone.join.joining')
              : t(mode === 'ask' ? 'Pages.lobby.ask' : 'Phone.join.submit')}
          </button>
        )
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
  const [sheet, setSheet] = useState<'name' | 'topic' | 'invite' | 'leave'>();
  const [busy, setBusy] = useState(false);
  const [editError, setEditError] = useState<string>();
  const closeSheet = useCallback(() => {
    if (busy) return;
    setSheet(undefined);
    setEditError(undefined);
  }, [busy]);
  const myUserId = mx.getSafeUserId();
  const can = (event: string) => space.currentState.maySendStateEvent(event, myUserId);
  const canInvite = space.canInvite(myUserId);

  const saveState = (send: () => Promise<unknown>) => {
    setBusy(true);
    setEditError(undefined);
    send().then(
      () => {
        setBusy(false);
        setSheet(undefined);
      },
      (failure) => {
        setBusy(false);
        setEditError(t(failureKey(failure)));
      }
    );
  };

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
          <RoomAvatar
            roomId={space.roomId}
            src={getRoomAvatarUrl(mx, space, 96, authenticated)}
            alt={name}
            renderFallback={() => nameInitials(name)}
          />
        </PhoneAvatar>
        <span className={css.lobbyMeta}>
          {t('Phone.room.members', { count: space.getJoinedMemberCount() })}
        </span>
        {topic && <p className={css.lobbyTopic}>{topic}</p>}
      </div>
      <Section title={t('Phone.lobby.manage')}>
        <ValueRow
          leading={<RowIcon src={Icons.Pencil} />}
          title={t('Phone.create.name')}
          value={name}
          onClick={can(StateEvent.RoomName) ? () => setSheet('name') : undefined}
        />
        <ValueRow
          leading={<RowIcon src={Icons.Info} />}
          title={t('Phone.create.topic')}
          value={topic || t('Phone.roomSettings.no_topic')}
          onClick={can(StateEvent.RoomTopic) ? () => setSheet('topic') : undefined}
        />
        {canInvite && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.UserPlus} />}
            title={t('Phone.invite.people')}
            onClick={() => setSheet('invite')}
          />
        )}
        {can(StateEvent.SpaceChild) && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Plus} />}
            title={t('Phone.lobby.new_room')}
            onClick={() =>
              navigate(`${getHomeCreatePath()}?space=${encodeURIComponent(space.roomId)}`)
            }
          />
        )}
      </Section>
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
      <Section>
        <ListRow
          height={56}
          critical
          leading={<RowIcon src={Icons.LogOut} />}
          title={t('Phone.lobby.leave')}
          onClick={() => setSheet('leave')}
        />
      </Section>
      <TextEditSheet
        open={sheet === 'name'}
        title={t('Phone.create.name')}
        initial={name}
        maxLength={255}
        error={editError}
        busy={busy}
        busyLabel={t('Phone.roomSettings.saving')}
        doneLabel={t('Phone.roomSettings.save')}
        onDone={(value) => {
          const next = value.trim();
          if (!next || next === name) setSheet(undefined);
          else saveState(() => mx.sendStateEvent(space.roomId, EventType.RoomName, { name: next }));
        }}
        onClose={closeSheet}
      />
      <TextEditSheet
        open={sheet === 'topic'}
        title={t('Phone.create.topic')}
        initial={topic ?? ''}
        error={editError}
        busy={busy}
        busyLabel={t('Phone.roomSettings.saving')}
        doneLabel={t('Phone.roomSettings.save')}
        onDone={(value) => {
          const next = value.trim();
          if (next === (topic ?? '')) setSheet(undefined);
          else
            saveState(() => mx.sendStateEvent(space.roomId, EventType.RoomTopic, { topic: next }));
        }}
        onClose={closeSheet}
      />
      <InviteSheet room={space} open={sheet === 'invite'} onClose={closeSheet} />
      <ConfirmSheet
        open={sheet === 'leave'}
        title={t('Phone.roomInfo.leave_title', { name })}
        text={t('Phone.lobby.leave_text')}
        error={editError}
        action={t('Phone.common.leave')}
        busyAction={t('Phone.common.leaving')}
        critical
        busy={busy}
        onConfirm={() => {
          setBusy(true);
          setEditError(undefined);
          mx.leave(space.roomId).then(
            () => {
              setBusy(false);
              navigate(getHomePath(), { replace: true });
            },
            (failure) => {
              setBusy(false);
              setEditError(t(failureKey(failure)));
            }
          );
        }}
        onClose={closeSheet}
      />
    </FormScreen>
  );
}

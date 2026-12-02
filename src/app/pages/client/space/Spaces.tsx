import React, { useEffect, useReducer, useState } from 'react';
import { useAtomValue } from 'jotai';
import { Avatar, Box, Button, Icon, Scroll, Text } from 'folds';
import { JoinRule, Room, RoomEvent, RoomState, RoomStateEvent } from 'matrix-js-sdk';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../../icons';
import { JoinAddressPrompt } from '../../../components/join-address-prompt';
import { RoomAvatar } from '../../../components/room-avatar';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useLocalRoomSummary } from '../../../hooks/useLocalRoomSummary';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { nameInitials } from '../../../utils/common';
import { getCanonicalAliasOrRoomId, mxcUrlToHttp } from '../../../utils/matrix';
import {
  encodeSearchParamValueArray,
  getCreatePath,
  getExplorePath,
  getSpacePath,
  withSearchParam,
} from '../../pathUtils';
import { _RoomSearchParams } from '../../paths';
import * as css from './spaces.css';

function SpaceRow({ room, authenticated }: { room: Room; authenticated: boolean }) {
  const mx = useMatrixClient();
  const { avatarUrl, name, topic, joinRule, memberCount = 0 } = useLocalRoomSummary(room);
  const src = avatarUrl
    ? mxcUrlToHttp(mx, avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  const labels: Partial<Record<JoinRule, string>> = {
    [JoinRule.Public]: 'Public',
    [JoinRule.Invite]: 'Private',
  };
  const privacy = (joinRule && labels[joinRule]) ?? 'Restricted access';

  return (
    <li>
      <Link to={getSpacePath(getCanonicalAliasOrRoomId(mx, room.roomId))} className={css.Row}>
        <Avatar size="500" radii="400">
          <RoomAvatar roomId={room.roomId} src={src} renderFallback={() => nameInitials(name)} />
        </Avatar>
        <span className={css.Summary}>
          <strong className={css.Truncate}>{name}</strong>
          <span className={css.Meta}>
            {privacy} · {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </span>
          {topic && <span className={css.Truncate}>{topic}</span>}
        </span>
        <Icon src={Icons.ChevronRight} size="200" />
      </Link>
    </li>
  );
}

export function Spaces() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const ids = useAtomValue(allRoomsAtom);
  const [joinOpen, setJoinOpen] = useState(false);
  const [, refresh] = useReducer((version: number) => version + 1, 0);
  useEffect(() => {
    const updateSpace = (state: RoomState) => {
      if (mx.getRoom(state.roomId)?.isSpaceRoom()) refresh();
    };
    mx.on(RoomEvent.Name, refresh);
    mx.on(RoomStateEvent.Update, updateSpace);
    return () => {
      mx.off(RoomEvent.Name, refresh);
      mx.off(RoomStateEvent.Update, updateSpace);
    };
  }, [mx]);

  const spaces = ids
    .flatMap((id) => {
      const room = mx.getRoom(id);
      return room?.isSpaceRoom() ? [room] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Scroll size="300" hideTrack direction="Vertical" variant="Background">
      <main className={css.Directory}>
        <header className={css.Header}>
          <Icon src={Icons.Space} size="500" />
          <h1>Spaces</h1>
          <Text size="T400">Organize your teams and their channels in Matrix spaces.</Text>
          <Box gap="200" wrap="Wrap">
            <Button as={Link} to={getCreatePath()} variant="Primary">
              <Icon src={Icons.Plus} size="100" />
              <Text size="B300">Create space</Text>
            </Button>
            <Button onClick={() => setJoinOpen(true)}>
              <Text size="B300">Join by address</Text>
            </Button>
            <Button as={Link} to={getExplorePath()} fill="None">
              <Text size="B300">Explore</Text>
            </Button>
          </Box>
        </header>
        <section aria-label="Your spaces">
          <h2 className={css.Count}>
            {spaces.length} {spaces.length === 1 ? 'space' : 'spaces'}
          </h2>
          {spaces.length === 0 && <p>You haven’t joined any spaces yet.</p>}
          <ul className={css.List}>
            {spaces.map((room) => (
              <SpaceRow key={room.roomId} room={room} authenticated={authenticated} />
            ))}
          </ul>
        </section>
      </main>
      {joinOpen && (
        <JoinAddressPrompt
          onCancel={() => setJoinOpen(false)}
          onOpen={(address, via) => {
            setJoinOpen(false);
            const path = getSpacePath(address);
            navigate(
              via
                ? withSearchParam<_RoomSearchParams>(path, {
                    viaServers: encodeSearchParamValueArray(via),
                  })
                : path
            );
          }}
        />
      )}
    </Scroll>
  );
}

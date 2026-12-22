import React, { useEffect, useReducer, useState } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Avatar, Box, Button, Icon, Scroll, Text } from 'folds';
import { JoinRule, Room, RoomEvent, RoomState, RoomStateEvent } from 'matrix-js-sdk';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../../icons';
import { JoinAddressPrompt } from '../../../components/join-address-prompt';
import { Page } from '../../../components/page';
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
  getSpacePath,
  withSearchParam,
} from '../../pathUtils';
import { _RoomSearchParams } from '../../paths';
import * as css from './spaces.css';
import { TopWash } from '../../../styles/Wash.css';

function SpaceRow({ room, authenticated }: { room: Room; authenticated: boolean }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { avatarUrl, name, topic, joinRule, memberCount = 0 } = useLocalRoomSummary(room);
  const src = avatarUrl
    ? mxcUrlToHttp(mx, avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  const labels: Partial<Record<JoinRule, string>> = {
    [JoinRule.Public]: t('Desktop.shell.spaces_page.public'),
    [JoinRule.Invite]: t('Desktop.shell.spaces_page.private'),
  };
  const privacy = (joinRule && labels[joinRule]) ?? t('Desktop.shell.spaces_page.restricted');

  return (
    <li>
      <Link to={getSpacePath(getCanonicalAliasOrRoomId(mx, room.roomId))} className={css.Row}>
        <Avatar size="500" radii="400">
          <RoomAvatar roomId={room.roomId} src={src} renderFallback={() => nameInitials(name)} />
        </Avatar>
        <span className={css.Summary}>
          <strong className={css.Truncate}>{name}</strong>
          <span className={css.Meta}>
            {privacy} · {t('Desktop.shell.spaces_page.members', { count: memberCount })}
          </span>
          {topic && <span className={classNames(css.Truncate, css.Meta)}>{topic}</span>}
        </span>
        <Icon src={Icons.ChevronRight} size="200" />
      </Link>
    </li>
  );
}

export function Spaces() {
  const { t } = useTranslation();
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
    <Page className={TopWash}>
      <Scroll size="300" hideTrack visibility="Hover">
        <main className={css.Directory}>
          <header className={css.Header}>
            <Box grow="Yes" direction="Column" gap="100">
              <Text as="h1" size="H2">
                {t('Desktop.shell.spaces')}
              </Text>
              <Text size="T300" priority="400">
                {t('Desktop.shell.spaces_page.text')}
              </Text>
            </Box>
            <Box shrink="No" gap="200" wrap="Wrap">
              <Button
                size="400"
                radii="300"
                variant="Secondary"
                fill="Soft"
                onClick={() => setJoinOpen(true)}
              >
                <Text as="span" size="B400">
                  {t('Desktop.home.join_address')}
                </Text>
              </Button>
              <Button as={Link} to={getCreatePath()} size="400" radii="300" variant="Primary">
                <Text as="span" size="B400">
                  {t('Desktop.shell.menu.create_space')}
                </Text>
              </Button>
            </Box>
          </header>
          <section aria-label={t('Desktop.shell.spaces_page.yours')}>
            <h2 className={css.Count}>
              {t('Desktop.shell.spaces_page.count', { count: spaces.length })}
            </h2>
            {spaces.length === 0 && <p>{t('Desktop.shell.spaces_page.empty')}</p>}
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
    </Page>
  );
}

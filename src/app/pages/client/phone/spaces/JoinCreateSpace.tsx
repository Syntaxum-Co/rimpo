import React, { useCallback, useState } from 'react';
import { Icon } from 'folds';
import { JoinRule, Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useLocalRoomSummary } from '../../../../hooks/useLocalRoomSummary';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { getCanonicalAliasOrRoomId } from '../../../../utils/matrix';
import { JoinAddress } from '../../../../components/join-address-prompt';
import {
  encodeSearchParamValueArray,
  getCreatePath,
  getExplorePath,
  getSpaceLobbyPath,
  getSpacePath,
  withSearchParam,
} from '../../../pathUtils';
import { _RoomSearchParams } from '../../../paths';
import { EmptyState, FormScreen, ListRow, Section } from '../chrome';
import { EntryAvatar } from '../conversations/SpaceSwitcherSheet';
import { JoinRoomSheet } from '../conversations/JoinRoomSheet';
import { useRoomListRevision } from '../hooks/usePreview';
import { usePhoneBack } from '../hooks/usePhoneBack';
import * as listCss from '../conversations/conversations.css';

const PRIVACY: Partial<Record<JoinRule, string>> = {
  [JoinRule.Public]: 'Phone.spaces.public',
  [JoinRule.Invite]: 'Phone.spaces.private',
};

/** One of the account's spaces: who can join it and how many members it has. */
function SpaceRow({ space, onOpen }: { space: Room; onOpen: (space: Room) => void }) {
  const { t } = useTranslation();
  const { name, joinRule, memberCount = 0 } = useLocalRoomSummary(space);
  const privacy = t((joinRule && PRIVACY[joinRule]) ?? 'Phone.spaces.restricted');
  return (
    <ListRow
      height={72}
      leading={<EntryAvatar entry={{ kind: 'space', spaceId: space.roomId }} />}
      title={name}
      subtitle={`${privacy} · ${t('Phone.room.members', { count: memberCount })}`}
      onClick={() => onOpen(space)}
    />
  );
}

/**
 * Spaces: create one, join one by address, or open one of yours in its lobby. The phone face
 * of Cinny's Spaces page; joining by address goes through the join preview.
 */
export function JoinCreateSpace() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const ids = useAtomValue(allRoomsAtom);
  useRoomListRevision();
  const [joinOpen, setJoinOpen] = useState(false);
  const closeJoin = useCallback(() => setJoinOpen(false), []);

  const spaces = ids
    .flatMap((id) => {
      const room = mx.getRoom(id);
      return room?.isSpaceRoom() ? [room] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // The space opens from the sheet: it takes the sheet's back entry.
  const handleJoin = ({ roomIdOrAlias, viaServers }: JoinAddress) => {
    const path = getSpacePath(roomIdOrAlias);
    setJoinOpen(false);
    navigate(
      viaServers
        ? withSearchParam<_RoomSearchParams>(path, {
            viaServers: encodeSearchParamValueArray(viaServers),
          })
        : path,
      { replace: true }
    );
  };

  const actionIcon = (src: typeof Icons.Plus) => (
    <span className={`${listCss.sheetIcon} ${listCss.sheetAction}`}>
      <Icon src={src} size="200" />
    </span>
  );

  return (
    <FormScreen title={t('Phone.spaces.screen_title')} onBack={back}>
      <Section>
        <ListRow
          height={56}
          leading={actionIcon(Icons.Plus)}
          title={<span className={listCss.sheetAction}>{t('Phone.spaces.create')}</span>}
          onClick={() => navigate(getCreatePath())}
        />
        <ListRow
          height={56}
          leading={actionIcon(Icons.LogIn)}
          title={<span className={listCss.sheetAction}>{t('Phone.spaces.join_address')}</span>}
          onClick={() => setJoinOpen(true)}
        />
        <ListRow
          height={56}
          leading={actionIcon(Icons.Explore)}
          title={<span className={listCss.sheetAction}>{t('Pages.explore.explore_spaces')}</span>}
          onClick={() => navigate(`${getExplorePath()}?type=spaces`)}
        />
      </Section>
      <Section title={t('Phone.spaces.yours')}>
        {spaces.length === 0 ? (
          <EmptyState
            icon={Icons.Space}
            title={t('Phone.spaces.none_title')}
            text={t('Phone.spaces.none_text')}
          />
        ) : (
          spaces.map((space) => (
            <SpaceRow
              key={space.roomId}
              space={space}
              onOpen={(room) =>
                navigate(getSpaceLobbyPath(getCanonicalAliasOrRoomId(mx, room.roomId)))
              }
            />
          ))
        )}
      </Section>
      <JoinRoomSheet
        open={joinOpen}
        onClose={closeJoin}
        onJoin={handleJoin}
        title={t('Phone.spaces.join_address')}
        label={t('Phone.spaces.address_label')}
      />
    </FormScreen>
  );
}

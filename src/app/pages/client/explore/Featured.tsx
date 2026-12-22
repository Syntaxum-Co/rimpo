import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Icon, IconButton, Scroll, Text, config } from 'folds';
import { useAtomValue } from 'jotai';
import { Icons } from '../../../icons';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { RoomCard, RoomCardGrid } from '../../../components/room-card';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { RoomSummaryLoader } from '../../../components/RoomSummaryLoader';
import { Page, PageHeader } from '../../../components/page';
import { JoinAddressPrompt } from '../../../components/join-address-prompt';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { getMxIdServer } from '../../../utils/matrix';
import {
  encodeSearchParamValueArray,
  getExploreServerPath,
  getHomeRoomPath,
  withSearchParam,
} from '../../pathUtils';
import { _RoomSearchParams } from '../../paths';
import { RoomTopicViewer } from '../../../components/room-topic-viewer';
import * as css from './style.css';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import { BackRouteHandler } from '../../../components/BackRouteHandler';
import { TopWash } from '../../../styles/Wash.css';

export function FeaturedRooms() {
  const { t } = useTranslation();
  const { featuredCommunities } = useClientConfig();
  const { rooms, spaces } = featuredCommunities ?? {};
  const allRooms = useAtomValue(allRoomsAtom);
  const screenSize = useScreenSizeContext();
  const { navigateSpace, navigateRoom } = useRoomNavigate();
  const navigate = useNavigate();
  const mx = useMatrixClient();
  const myUserId = mx.getUserId();
  const userServer = myUserId ? getMxIdServer(myUserId) : undefined;
  const [joinPrompt, setJoinPrompt] = useState(false);

  return (
    <Page className={TopWash}>
      {screenSize === ScreenSize.Mobile && (
        <PageHeader>
          <Box shrink="No">
            <BackRouteHandler>
              {(onBack) => (
                <IconButton onClick={onBack}>
                  <Icon src={Icons.ArrowLeft} />
                </IconButton>
              )}
            </BackRouteHandler>
          </Box>
        </PageHeader>
      )}
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <div className={css.ExploreContent}>
            <header>
              <h1 className={css.ExploreTitle}>{t('Desktop.explore.featured_title')}</h1>
              <p className={css.ExploreSubtitle}>{t('Desktop.explore.featured_text')}</p>
            </header>
            <Box direction="Column" gap="700">
              {spaces && spaces.length > 0 && (
                <Box direction="Column" gap="400">
                  <Text size="H4">{t('Desktop.explore.featured_spaces')}</Text>
                  <RoomCardGrid>
                    {spaces.map((roomIdOrAlias) => (
                      <RoomSummaryLoader key={roomIdOrAlias} roomIdOrAlias={roomIdOrAlias}>
                        {(roomSummary) => (
                          <RoomCard
                            roomIdOrAlias={roomIdOrAlias}
                            allRooms={allRooms}
                            avatarUrl={roomSummary?.avatar_url}
                            name={roomSummary?.name}
                            topic={roomSummary?.topic}
                            memberCount={roomSummary?.num_joined_members}
                            joinRule={roomSummary?.join_rule}
                            roomId={roomSummary?.room_id}
                            onView={navigateSpace}
                            renderTopicViewer={(name, topic, requestClose) => (
                              <RoomTopicViewer
                                name={name}
                                topic={topic}
                                requestClose={requestClose}
                              />
                            )}
                          />
                        )}
                      </RoomSummaryLoader>
                    ))}
                  </RoomCardGrid>
                </Box>
              )}
              {rooms && rooms.length > 0 && (
                <Box direction="Column" gap="400">
                  <Text size="H4">{t('Desktop.explore.featured_rooms_heading')}</Text>
                  <RoomCardGrid>
                    {rooms.map((roomIdOrAlias) => (
                      <RoomSummaryLoader key={roomIdOrAlias} roomIdOrAlias={roomIdOrAlias}>
                        {(roomSummary) => (
                          <RoomCard
                            roomIdOrAlias={roomIdOrAlias}
                            allRooms={allRooms}
                            avatarUrl={roomSummary?.avatar_url}
                            name={roomSummary?.name}
                            topic={roomSummary?.topic}
                            memberCount={roomSummary?.num_joined_members}
                            joinRule={roomSummary?.join_rule}
                            roomId={roomSummary?.room_id}
                            onView={navigateRoom}
                            renderTopicViewer={(name, topic, requestClose) => (
                              <RoomTopicViewer
                                name={name}
                                topic={topic}
                                requestClose={requestClose}
                              />
                            )}
                          />
                        )}
                      </RoomSummaryLoader>
                    ))}
                  </RoomCardGrid>
                </Box>
              )}
              {((spaces && spaces.length === 0 && rooms && rooms.length === 0) ||
                (!spaces && !rooms)) && (
                <section className={css.EmptyCard}>
                  <Text size="H5">{t('Desktop.explore.featured_empty_title')}</Text>
                  <Text size="T300" className={css.EmptyText}>
                    {t('Desktop.explore.featured_empty')}
                  </Text>
                  <Box gap="200" wrap="Wrap" style={{ marginTop: config.space.S200 }}>
                    {userServer && (
                      <Button
                        size="400"
                        radii="300"
                        variant="Primary"
                        before={<Icon size="100" src={Icons.Server} />}
                        onClick={() => navigate(getExploreServerPath(userServer))}
                      >
                        <Text as="span" size="B400">
                          {t('Desktop.explore.browse', { server: userServer })}
                        </Text>
                      </Button>
                    )}
                    <Button
                      size="400"
                      radii="300"
                      variant="Primary"
                      fill="Soft"
                      before={<Icon size="100" src={Icons.Link} />}
                      onClick={() => setJoinPrompt(true)}
                    >
                      <Text as="span" size="B400">
                        {t('Desktop.home.join_address')}
                      </Text>
                    </Button>
                  </Box>
                </section>
              )}
            </Box>
          </div>
        </Scroll>
      </Box>
      {joinPrompt && (
        <JoinAddressPrompt
          onCancel={() => setJoinPrompt(false)}
          onOpen={(roomIdOrAlias, viaServers, eventId) => {
            setJoinPrompt(false);
            const path = getHomeRoomPath(roomIdOrAlias, eventId);
            navigate(
              viaServers
                ? withSearchParam<_RoomSearchParams>(path, {
                    viaServers: encodeSearchParamValueArray(viaServers),
                  })
                : path
            );
          }}
        />
      )}
    </Page>
  );
}

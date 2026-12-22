import classNames from 'classnames';
import React, { useState } from 'react';
import { Avatar, Box, Button, Icon, Scroll, Spinner, Text, toRem } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { Modal500 } from '../../../components/Modal500';
import { FadeIn } from '../../../styles/Motion.css';
import { Page, PageContent, PageContentCenter } from '../../../components/page';
import { UserAvatar } from '../../../components/user-avatar';
import { PROVIDER_NAMES } from '../../../features/agents/providers';
import { Settings, SettingsPages } from '../../../features/settings';
import { AgentLog, ToolApprovals } from '../../../features/agents/approvals/ToolApprovals';
import { nameInitials } from '../../../utils/common';
import { mxcUrlToHttp } from '../../../utils/matrix';
import { useAgentDirectory } from '../phone/agents/useAgentDirectory';
import { useRecentAgentActivity } from '../phone/agents/useRecentAgentActivity';
import { PhoneAgent, formatAgentTime } from '../phone/data/agents';
import { useMinuteNow } from '../phone/hooks/useMinuteNow';
import { useRoomLabel } from '../phone/hooks/useRoomLabel';
import { AGENTS_DOCS_URL } from '../welcome/links';
import { useCanManageAgents } from '../welcome/useCanManageAgents';
import * as css from './Agents.css';
import { TopWash } from '../../../styles/Wash.css';

const ROOM_LINKS = 4;

function AgentCard({ agent }: { agent: PhoneAgent }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const roomLabel = useRoomLabel();
  const { navigateRoom } = useRoomNavigate();
  const [allRooms, setAllRooms] = useState(false);
  const mxc = agent.roomIdsHere
    .map((id) => mx.getRoom(id)?.getMember(agent.matrixUserId)?.getMxcAvatarUrl())
    .find((url): url is string => !!url);
  const src = mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined;
  const rooms = allRooms ? agent.roomIdsHere : agent.roomIdsHere.slice(0, ROOM_LINKS);
  const hidden = agent.roomIdsHere.length - rooms.length;

  return (
    <li className={css.Card}>
      <Avatar size="400" radii="Pill">
        <UserAvatar
          userId={agent.matrixUserId}
          src={src}
          renderFallback={() => (
            <span className={css.Mark}>{nameInitials(agent.name).slice(0, 1)}</span>
          )}
        />
      </Avatar>
      <Box direction="Column" gap="100" style={{ minWidth: 0 }}>
        <Box alignItems="Center" gap="200">
          <Text as="h2" size="H5" truncate>
            {agent.name}
          </Text>
          <span className={css.Tag}>{t('Desktop.shell.agents_page.ai')}</span>
        </Box>
        {agent.description && <Text size="T300">{agent.description}</Text>}
        <Text size="T200" priority="300">
          {PROVIDER_NAMES[agent.provider]}
          {agent.model && ` · ${agent.model}`}
        </Text>
        <div className={css.Rooms}>
          {rooms.map((roomId) => (
            <button
              key={roomId}
              type="button"
              className={css.RoomLink}
              onClick={() => navigateRoom(roomId)}
            >
              {roomLabel(roomId)}
            </button>
          ))}
          {hidden > 0 && (
            <button type="button" className={css.RoomLink} onClick={() => setAllRooms(true)}>
              {t('Desktop.shell.agents_page.more_rooms', { count: hidden })}
            </button>
          )}
        </div>
      </Box>
    </li>
  );
}

/** The agents you can call in your rooms, from any space, and what they answered lately. */
export function Agents() {
  const { t, i18n } = useTranslation();
  const { navigateRoom } = useRoomNavigate();
  const roomLabel = useRoomLabel();
  const now = useMinuteNow();
  const { everywhere, source, unavailable, loading } = useAgentDirectory();
  const activity = useRecentAgentActivity(everywhere, 8);
  const canManage = useCanManageAgents() && source === 'gateway' && !unavailable && !loading;
  const [managing, setManaging] = useState(false);

  return (
    <Page className={classNames(FadeIn, TopWash)}>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <Box
                direction="Column"
                gap="600"
                style={{ paddingTop: toRem(40) }}
                aria-busy={loading}
              >
                <Box alignItems="Start" gap="400">
                  <Box grow="Yes" direction="Column" gap="100">
                    <Text as="h1" size="H2">
                      {t('Desktop.shell.agents')}
                    </Text>
                    <Text size="T300" priority="400">
                      {t('Desktop.shell.agents_page.text')}
                    </Text>
                  </Box>
                  <Box shrink="No">
                    {canManage ? (
                      <Button
                        size="400"
                        radii="300"
                        variant="Primary"
                        onClick={() => setManaging(true)}
                      >
                        <Text as="span" size="B400">
                          {t('Desktop.shell.agents_page.manage')}
                        </Text>
                      </Button>
                    ) : (
                      <Button
                        as="a"
                        href={AGENTS_DOCS_URL}
                        target="_blank"
                        rel="noreferrer noopener"
                        size="400"
                        radii="300"
                        variant="Secondary"
                        fill="Soft"
                      >
                        <Text as="span" size="B400">
                          {t('Desktop.shell.agents_page.docs')}
                        </Text>
                      </Button>
                    )}
                  </Box>
                </Box>
                <ToolApprovals agents={everywhere} />
                {unavailable && (
                  <Text role="status" size="T300" className={css.Notice}>
                    {t('Desktop.shell.agents_page.unavailable')}
                  </Text>
                )}
                {loading && everywhere.length === 0 && (
                  <Box justifyContent="Center">
                    <Spinner variant="Secondary" size="400" />
                  </Box>
                )}
                {!loading && everywhere.length === 0 && (
                  <Box
                    direction="Column"
                    alignItems="Center"
                    gap="200"
                    style={{ padding: `${toRem(40)} 0` }}
                  >
                    <Icon size="600" src={Icons.Bot} />
                    <Text as="h2" size="H4" align="Center">
                      {t('Desktop.shell.agents_page.empty_title')}
                    </Text>
                    <Text size="T300" priority="400" align="Center">
                      {t('Desktop.shell.agents_page.empty_text')}
                    </Text>
                  </Box>
                )}
                {everywhere.length > 0 && (
                  <Box
                    as="ul"
                    direction="Column"
                    gap="300"
                    style={{ listStyle: 'none', margin: 0, padding: 0 }}
                  >
                    {everywhere.map((agent) => (
                      <AgentCard key={agent.id} agent={agent} />
                    ))}
                  </Box>
                )}
                {activity.length > 0 && (
                  <Box as="section" direction="Column" gap="200" aria-labelledby="agents-activity">
                    <Text as="h2" id="agents-activity" size="H5">
                      {t('Desktop.shell.agents_page.activity')}
                    </Text>
                    <div style={{ margin: `0 ${toRem(-12)}` }}>
                      {activity.map((item) => (
                        <button
                          key={item.eventId}
                          type="button"
                          className={css.ActivityRow}
                          onClick={() => navigateRoom(item.roomId, item.answerId)}
                        >
                          <Icon size="200" src={Icons.Bot} />
                          <Box as="span" grow="Yes" style={{ minWidth: 0 }}>
                            <Text as="span" size="T300" truncate>
                              {t('Desktop.shell.agents_page.replied_in', {
                                agent: item.agentName,
                                room: roomLabel(item.roomId),
                              })}
                            </Text>
                          </Box>
                          <Text as="span" size="T200" priority="300">
                            <time dateTime={new Date(item.ts).toISOString()}>
                              {formatAgentTime(item.ts, now, i18n.language)}
                            </time>
                          </Text>
                        </button>
                      ))}
                    </div>
                  </Box>
                )}
                <AgentLog />
              </Box>
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
      {managing && (
        <Modal500 requestClose={() => setManaging(false)}>
          <Settings
            initialPage={SettingsPages.AgentsPage}
            requestClose={() => setManaging(false)}
          />
        </Modal500>
      )}
    </Page>
  );
}

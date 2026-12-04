import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { mDirectAtom } from '../../../../state/mDirectList';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { UserAvatar } from '../../../../components/user-avatar';
import { RoomAvatar } from '../../../../components/room-avatar';
import { PROVIDER_NAMES } from '../../../../features/agents/providers';
import { useCanManageAgents } from '../../welcome/useCanManageAgents';
import {
  getAgentPath,
  getAgentsManagePath,
  getHomeSearchPath,
  getSpacesPath,
} from '../../../pathUtils';
import { LargeHeader, ListRow } from '../chrome';
import { usePhoneEntry } from '../state';
import { AgentActivity, formatAgentTime, PhoneAgent } from '../data/agents';
import {
  PhoneAvatar,
  SpaceSwitcherSheet,
  TintedInitials,
  useEntryName,
} from '../conversations/SpaceSwitcherSheet';
import { OwnAvatar, WorkspaceMark } from '../conversations/TabHeaderMarks';
import * as listCss from '../conversations/conversations.css';
import { useAgentDirectory } from './useAgentDirectory';
import { useRecentAgentActivity } from './useRecentAgentActivity';
import * as css from './agents.css';

/** What `AgentAvatar` needs: the directory's agents and the manager's both fit. */
export type AvatarAgent = Pick<PhoneAgent, 'name' | 'matrixUserId' | 'roomIdsHere'>;

/** An agent's picture from a room it shares with you, else its mint initial on petrol. */
export function AgentAvatar({ agent, size }: { agent: AvatarAgent; size: 48 | 64 }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const mxc = agent.roomIdsHere
    .map((id) => mx.getRoom(id)?.getMember(agent.matrixUserId)?.getMxcAvatarUrl())
    .find((url): url is string => !!url);
  const src = mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined;
  return (
    <PhoneAvatar size={size} shape="circle">
      <UserAvatar
        userId={agent.matrixUserId}
        src={src}
        renderFallback={() => (
          <span className={css.agentMark}>{nameInitials(agent.name).slice(0, 1)}</span>
        )}
      />
    </PhoneAvatar>
  );
}

/** The small "AI" tag after an agent's name. */
export function AiTag() {
  const { t } = useTranslation();
  return (
    <span data-ai-tag className={css.aiTag}>
      {t('Phone.agents.ai')}
    </span>
  );
}

/** A room's 48 dp avatar as in Chats: a rounded square, or a circle for direct messages. */
export function RoomRowAvatar({ roomId, size = 48 }: { roomId: string; size?: 32 | 48 }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const directs = useAtomValue(mDirectAtom);
  const room = mx.getRoom(roomId);
  if (!room) return null;
  const direct = directs.has(roomId);
  return (
    <PhoneAvatar size={size} shape={direct ? 'circle' : 'square'}>
      <RoomAvatar
        roomId={roomId}
        src={
          direct
            ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
            : getRoomAvatarUrl(mx, room, 96, authenticated)
        }
        renderFallback={() => <TintedInitials id={roomId} name={room.name} />}
      />
    </PhoneAvatar>
  );
}

/** "#name" for rooms, the person's name for direct messages. */
export const useRoomLabel = (): ((roomId: string) => string) => {
  const mx = useMatrixClient();
  const directs = useAtomValue(mDirectAtom);
  return useCallback(
    (roomId: string) => {
      const name = mx.getRoom(roomId)?.name ?? roomId;
      return directs.has(roomId) ? name : `#${name}`;
    },
    [mx, directs]
  );
};

/** "text · N rooms": the text gives way, the count always shows whole. */
export function SubtitleWithCount({ text, count }: { text?: string; count: string }) {
  return (
    <span className={css.subtitleLine}>
      {text && <span className={css.subtitleClip}>{text}</span>}
      {text && <span className={css.subtitleKeep}>&nbsp;·&nbsp;</span>}
      <span className={css.subtitleKeep}>{count}</span>
    </span>
  );
}

function AgentRow({ agent, onOpen }: { agent: PhoneAgent; onOpen: (agent: PhoneAgent) => void }) {
  const { t } = useTranslation();
  const rooms = t('Phone.agents.rooms', { count: agent.roomIdsHere.length });
  return (
    <ListRow
      leading={<AgentAvatar agent={agent} size={48} />}
      title={
        <span className={css.nameLine}>
          <span className={css.name}>{agent.name}</span>
          <AiTag />
        </span>
      }
      subtitle={<SubtitleWithCount text={agent.description} count={rooms} />}
      onClick={() => onOpen(agent)}
    />
  );
}

const MINUTE_MS = 60 * 1000;

/** The current time, moving on every minute, so "2 min ago" keeps up while the tab is open. */
const useMinuteNow = (): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

type ActivityRowProps = {
  activity: AgentActivity;
  now: number;
  roomLabel: string;
  onOpen: (activity: AgentActivity) => void;
};

function ActivityRow({ activity, now, roomLabel, onOpen }: ActivityRowProps) {
  const { t, i18n } = useTranslation();
  return (
    <ListRow
      leading={<RoomRowAvatar roomId={activity.roomId} />}
      title={
        <span className={css.name}>
          {t('Phone.agents.replied_in', { agent: activity.agentName, room: roomLabel })}
        </span>
      }
      subtitle={
        <span className={css.subtitle}>
          {PROVIDER_NAMES[activity.provider]} ·{' '}
          <time dateTime={new Date(activity.ts).toISOString()}>
            {formatAgentTime(activity.ts, now, i18n.language)}
          </time>
        </span>
      }
      onClick={() => onOpen(activity)}
    />
  );
}

/**
 * The Agents tab: the agents you can call in the current space, from the Gateway's directory
 * or the static config, then the latest agent replies in their rooms. Workspace administrators
 * also get "Manage agents". No FAB: the tab has no main action of its own.
 */
export function AgentsTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { navigateRoom } = useRoomNavigate();
  const [entry, setEntry] = usePhoneEntry();
  const entryName = useEntryName(entry);
  const roomLabel = useRoomLabel();
  const { agents, source, unavailable, loading } = useAgentDirectory();
  const activity = useRecentAgentActivity(agents);
  const now = useMinuteNow();
  // The Gateway decides who administers; the row waits for its directory to answer, too.
  const canManage = useCanManageAgents() && source === 'gateway' && !unavailable && !loading;
  const [switcher, setSwitcher] = useState(false);
  const closeSwitcher = useCallback(() => setSwitcher(false), []);

  const openAgent = useCallback(
    (agent: PhoneAgent) => navigate(getAgentPath(agent.id)),
    [navigate]
  );
  const openActivity = useCallback(
    (item: AgentActivity) => navigateRoom(item.roomId, item.answerId),
    [navigateRoom]
  );

  return (
    <div className={listCss.screen}>
      <LargeHeader
        title={t('Phone.tabs.agents')}
        subtitle={entryName}
        subtitleLabel={t('Phone.conversations.switch_space', { name: entryName })}
        onSubtitle={() => setSwitcher(true)}
        leading={<WorkspaceMark entry={entry} />}
        trailing={<OwnAvatar />}
        search={{
          placeholder: t('Phone.conversations.search'),
          onOpen: () => navigate(getHomeSearchPath()),
        }}
      />
      <div className={css.list} aria-busy={loading}>
        {unavailable && (
          <div role="status" className={css.notice}>
            <span className={css.noticeIcon}>
              <Icon src={Icons.Info} size="200" />
            </span>
            <span>
              <span className={css.noticeTitle}>{t('Phone.agents.unavailable')}</span>
              <span className={css.noticeText}>{t('Phone.agents.unavailable_hint')}</span>
            </span>
          </div>
        )}
        {!loading && agents.length === 0 && <p className={css.empty}>{t('Phone.agents.empty')}</p>}
        <div className={css.rows}>
          {agents.map((agent) => (
            <AgentRow key={agent.id} agent={agent} onOpen={openAgent} />
          ))}
          {canManage && (
            <ListRow
              leading={
                <span className={css.manageIcon}>
                  <Icon src={Icons.Setting} size="200" />
                </span>
              }
              title={<span className={css.name}>{t('Phone.agents.manage')}</span>}
              subtitle={<span className={css.subtitle}>{t('Phone.agents.manage_hint')}</span>}
              onClick={() => navigate(getAgentsManagePath())}
            />
          )}
        </div>
        {activity.length > 0 && (
          <section aria-labelledby="phone-agents-activity">
            <h2 id="phone-agents-activity" className={css.sectionLabel}>
              {t('Phone.agents.activity')}
            </h2>
            <div className={css.rows}>
              {activity.map((item) => (
                <ActivityRow
                  key={item.eventId}
                  activity={item}
                  now={now}
                  roomLabel={roomLabel(item.roomId)}
                  onOpen={openActivity}
                />
              ))}
            </div>
          </section>
        )}
      </div>
      <SpaceSwitcherSheet
        open={switcher}
        onClose={closeSwitcher}
        current={entry}
        onSelect={(next) => {
          setEntry(next);
          setSwitcher(false);
        }}
        onJoinOrCreate={() => {
          // Screens opened from a sheet replace the sheet's back entry, so back skips it.
          setSwitcher(false);
          navigate(getSpacesPath(), { replace: true });
        }}
      />
    </div>
  );
}

import React, { ReactNode, useCallback, useState } from 'react';
import { Icon } from 'folds';
import { useSetAtom } from 'jotai';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { PROVIDER_NAMES } from '../../../../features/agents/providers';
import { getAgentsPath } from '../../../pathUtils';
import { BottomSheet, EmptyState, ListRow, TopAppBar } from '../chrome';
import { pendingAskAtom } from '../state';
import { PhoneAgent } from '../data/agents';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { useAgentDirectory } from './useAgentDirectory';
import { AgentAvatar, AiTag } from './AgentsScreen';
import { RoomRowAvatar } from '../chrome/RoomRowAvatar';
import { useRoomLabel } from '../hooks/useRoomLabel';
import * as css from './agents.css';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={css.group} aria-label={title}>
      <h2 className={css.groupTitle}>{title}</h2>
      {children}
    </section>
  );
}

/**
 * One agent: what it does, the rooms where you can call it, its provider and model, and
 * "Ask in a room", which opens a room with the request sheet ready (picking the room in a sheet
 * when there are several).
 */
export function AgentDetail() {
  const { t } = useTranslation();
  const { agentId } = useParams();
  const back = usePhoneBack(getAgentsPath());
  const { navigateRoom } = useRoomNavigate();
  const setPendingAsk = useSetAtom(pendingAskAtom);
  const roomLabel = useRoomLabel();
  const { agents, everywhere, unavailable, loading } = useAgentDirectory();
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);

  // Rooms in the current space first; an agent reached by a link from elsewhere still shows.
  const agent: PhoneAgent | undefined =
    agents.find(({ id }) => id === agentId) ?? everywhere.find(({ id }) => id === agentId);
  const rooms = agent?.roomIdsHere ?? [];

  const askIn = (roomId: string, fromSheet: boolean) => {
    if (!agent) return;
    setPendingAsk({ roomId, agentId: agent.matrixUserId, at: Date.now() });
    if (fromSheet) {
      // Opened from a sheet: the room replaces the sheet's back entry, so back skips it.
      setPicking(false);
      navigateRoom(roomId, undefined, { replace: true });
    } else {
      navigateRoom(roomId);
    }
  };

  const ask = () => {
    if (rooms.length === 1) askIn(rooms[0], false);
    else setPicking(true);
  };

  if (!agent) {
    return (
      <div className={css.screen}>
        <TopAppBar title={t('Phone.agents.agent')} onBack={back} />
        <div className={css.detail} aria-busy={loading}>
          {!loading && (
            <EmptyState
              icon={Icons.Bot}
              title={t('Phone.agents.not_found')}
              text={t('Pages.agents.not_found_text')}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={css.screen}>
      <TopAppBar title={agent.name} onBack={back} />
      <div className={css.detail}>
        <div className={css.hero}>
          <AgentAvatar agent={agent} size={64} />
          <p className={css.heroName}>
            <span>{agent.name}</span>
            <AiTag />
          </p>
          <span className={css.heroId}>{agent.matrixUserId}</span>
          {agent.description && <p className={css.heroDescription}>{agent.description}</p>}
        </div>

        {/* With the Gateway down, rooms offer no agents to call, so there is nothing to ask in. */}
        {!unavailable && rooms.length > 0 && (
          <div className={css.actions}>
            <button type="button" className={css.askButton} onClick={ask}>
              <Icon src={Icons.Sparkles} size="200" />
              {t('Phone.agents.ask')}
            </button>
          </div>
        )}

        <Group title={t('Phone.agents.available_in')}>
          {rooms.map((roomId) => (
            <ListRow
              key={roomId}
              height={56}
              leading={<RoomRowAvatar roomId={roomId} size={32} />}
              title={roomLabel(roomId)}
              onClick={() => navigateRoom(roomId)}
            />
          ))}
        </Group>

        <Group title={t('Phone.agents.details')}>
          <ListRow
            height={56}
            title={PROVIDER_NAMES[agent.provider]}
            subtitle={t('Phone.agents.provider')}
          />
          {agent.model && (
            <ListRow height={56} title={agent.model} subtitle={t('Phone.agents.model')} />
          )}
        </Group>
      </div>

      <BottomSheet open={picking} onClose={closePicker} title={t('Phone.agents.choose_room')}>
        {rooms.map((roomId) => (
          <ListRow
            key={roomId}
            height={56}
            leading={<RoomRowAvatar roomId={roomId} size={32} />}
            title={roomLabel(roomId)}
            onClick={() => askIn(roomId, true)}
          />
        ))}
      </BottomSheet>
    </div>
  );
}

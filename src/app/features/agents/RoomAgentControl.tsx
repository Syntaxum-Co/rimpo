import React, { FormEvent, useRef, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { Room } from 'matrix-js-sdk';
import {
  Box,
  Button,
  Dialog,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
  TextArea,
  color,
  config,
} from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { ComposerButton } from '../room/composer/ComposerButton';
import { Membership, StateEvent } from '../../../types/matrix/room';
import { useAlive } from '../../hooks/useAlive';
import { useRoomAgentDirectory } from './RoomAgentDirectory';
import { useRoomMembers } from '../../hooks/useRoomMembers';
import { useStateEvent } from '../../hooks/useStateEvent';
import { getStateEvent } from '../../utils/room';
import { buildAgentMessage, MAX_AGENT_PROMPT_LENGTH, RoomAgent } from './agentEvents';

import { PROVIDER_NAMES } from './providers';

/**
 * Posts an agent request in the room. Rejects when either side has left, or when the room is
 * encrypted and the agent does not handle encryption itself (Gateway agents); the agent still
 * decides whether the request is authorized.
 */
export const sendAgentRequest = async (
  room: Room,
  agent: RoomAgent,
  prompt: string,
  threadRootId?: string
): Promise<void> => {
  if (
    (getStateEvent(room, StateEvent.RoomEncryption) && !agent.e2ee) ||
    room.getMyMembership() !== Membership.Join ||
    room.getMember(agent.matrixUserId)?.membership !== Membership.Join
  ) {
    throw new Error('Agent request not possible in this room');
  }
  await room.client.sendMessage(
    room.roomId,
    buildAgentMessage(agent.matrixUserId, prompt, agent.provider ?? 'openrouter', threadRootId)
  );
};

/**
 * The room's agents that are joined and can be called here. In an encrypted room, only agents
 * that handle encryption themselves.
 */
export const useCallableRoomAgents = (room: Room, agents: RoomAgent[]): RoomAgent[] => {
  const encryption = useStateEvent(room, StateEvent.RoomEncryption);
  const members = useRoomMembers(room.client, room.roomId);
  return agents.filter(
    ({ matrixUserId, e2ee }) =>
      (!encryption || e2ee) &&
      matrixUserId !== room.client.getUserId() &&
      members.some(
        (member) => member.userId === matrixUserId && member.membership === Membership.Join
      )
  );
};

type AgentRequestProps = {
  room: Room;
  threadRootId?: string;
  agents: RoomAgent[];
  onClose: () => void;
};

function AgentRequest({ room, threadRootId, agents, onClose }: AgentRequestProps) {
  const [selected, setSelected] = useState(agents[0]?.matrixUserId ?? '');
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
  const alive = useAlive();
  const agent = agents.find(({ matrixUserId }) => matrixUserId === selected);
  const provider = agent?.provider ?? 'openrouter';
  const providerName = PROVIDER_NAMES[provider];

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!agent || inFlight.current || !prompt.trim()) return;
    inFlight.current = true;
    setSending(true);
    setError(false);
    try {
      await sendAgentRequest(room, agent, prompt, threadRootId);
      if (alive()) onClose();
    } catch {
      if (alive()) setError(true);
    } finally {
      inFlight.current = false;
      if (alive()) setSending(false);
    }
  };

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap focusTrapOptions={{ onDeactivate: onClose, returnFocusOnDeactivate: true }}>
          <Dialog
            role="dialog"
            aria-modal="true"
            aria-label="Ask an agent"
            variant="Surface"
            style={{ maxWidth: 'min(30rem, calc(100vw - 2rem))' }}
          >
            <Box
              as="form"
              direction="Column"
              gap="400"
              style={{ padding: config.space.S400 }}
              onSubmit={submit}
            >
              <Text as="h2" size="H4">
                Ask an agent
              </Text>
              <Box as="label" direction="Column" gap="100">
                <Text size="L400">Agent</Text>
                <select
                  value={selected}
                  disabled={sending}
                  onChange={(event) => setSelected(event.target.value)}
                  style={{
                    width: '100%',
                    minWidth: 0,
                    font: 'inherit',
                    padding: config.space.S200,
                    background: color.Surface.Container,
                    color: color.Surface.OnContainer,
                  }}
                >
                  {agents.map(({ name, matrixUserId }) => (
                    <option key={matrixUserId} value={matrixUserId}>
                      {name} ({matrixUserId})
                    </option>
                  ))}
                </select>
              </Box>
              <Box as="label" direction="Column" gap="100">
                <Text size="L400">Request</Text>
                <TextArea
                  value={prompt}
                  onChange={(event) => setPrompt(event.currentTarget.value)}
                  rows={4}
                  maxLength={MAX_AGENT_PROMPT_LENGTH}
                  disabled={sending}
                  variant="Background"
                  outlined
                  required
                />
              </Box>
              <Text size="T300">
                This request is posted in this room. If authorized, the Gateway sends your text and
                the agent’s instructions to {providerName}
                {provider === 'openrouter' ? ' and the selected model provider' : ''}. If the agent
                uses tools, their results may also be sent to the provider.
              </Text>
              {error && (
                <Text role="alert" size="T300">
                  Could not send the request. Check the room and try again.
                </Text>
              )}
              <Box gap="200" justifyContent="End" wrap="Wrap">
                <Button type="button" onClick={onClose}>
                  Close
                </Button>
                <Button
                  type="submit"
                  variant="Primary"
                  disabled={!agent || !prompt.trim() || sending}
                >
                  {sending ? 'Sending…' : `Send to ${providerName}`}
                </Button>
              </Box>
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

function ConfiguredRoomAgents({
  room,
  threadRootId,
  agents,
  compact,
}: {
  room: Room;
  threadRootId?: string;
  agents: RoomAgent[];
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const available = useCallableRoomAgents(room, agents);
  if (available.length === 0) return null;

  return (
    <>
      <ComposerButton
        icon={Icons.Bot}
        label={t('Room.composer.ask_agent')}
        text={compact ? undefined : t('Room.composer.ask_agent')}
        onClick={() => setOpen(true)}
      />
      {open && (
        <AgentRequest
          room={room}
          threadRootId={threadRootId}
          agents={available}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function RoomAgentControl({
  room,
  threadRootId,
  compact,
}: {
  room: Room;
  threadRootId?: string;
  /** Narrow composers show only the icon. */
  compact?: boolean;
}) {
  const roomAgents = useRoomAgentDirectory();
  return roomAgents.length > 0 ? (
    <ConfiguredRoomAgents
      key={room.roomId}
      room={room}
      threadRootId={threadRootId}
      agents={roomAgents}
      compact={compact}
    />
  ) : null;
}

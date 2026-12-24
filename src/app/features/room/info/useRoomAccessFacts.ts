import { useMemo } from 'react';
import { HistoryVisibility, JoinRule, Room, RoomMember } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { StateEvent } from '../../../../types/matrix/room';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { useStateEvent } from '../../../hooks/useStateEvent';
import { useAgentIds } from '../../../pages/client/phone/hooks/useAgentIds';
import { readInviteFacts } from '../../../utils/roomFacts';
import { useRoomAgentDirectory } from '../../agents/RoomAgentDirectory';
import { useIsNotes } from '../../notes/useNotes';
import { getMemberServers, getRoomReaders, RoomReaders } from '../roomAccess';

const READER_ICONS: Record<RoomReaders, typeof Icons[keyof typeof Icons]> = {
  anyone: Icons.Globe,
  anyone_joins: Icons.Globe,
  space_joins: Icons.Space,
  servers: Icons.Server,
  people: Icons.Lock,
};
const SHOWN_SERVERS = 4;

const HISTORY_KEYS: Record<string, string> = {
  'RoomFacts.invite.history_world': 'Room.access.history_world',
  'RoomFacts.invite.history_all': 'Room.access.history_shared',
  'RoomFacts.invite.history_some': 'Room.access.history_some',
  'RoomFacts.invite.history_invited': 'Room.access.history_invited',
  'RoomFacts.invite.history_joined': 'Room.access.history_joined',
  'RoomFacts.invite.history_limited_later': 'Room.access.history_changed',
};

/** The room's facts, in plain words: who gets in, what they see, and where messages are kept. */
export const useRoomAccessFacts = (room: Room, members: RoomMember[], personName?: string) => {
  const { t } = useTranslation();
  const notes = useIsNotes(room.roomId);
  const encrypted = !!useStateEvent(room, StateEvent.RoomEncryption);
  const joinRule: string =
    useStateEvent(room, StateEvent.RoomJoinRules)?.getContent().join_rule ?? JoinRule.Invite;
  const history: string =
    useStateEvent(room, StateEvent.RoomHistoryVisibility)?.getContent().history_visibility ??
    HistoryVisibility.Shared;
  const servers = useMemo(
    () =>
      getMemberServers(
        members.filter(({ membership }) => membership === 'join').map(({ userId }) => userId)
      ),
    [members]
  );
  const readers = getRoomReaders({ encrypted, joinRule, history });

  // An agent answers through its AI provider, so "only people" would not be the whole truth.
  const listedIds = useAgentIds();
  const directory = useRoomAgentDirectory();
  const { agentManager } = useClientConfig();
  const agentIds = [...listedIds, ...directory.map(({ matrixUserId }) => matrixUserId)];
  const agents = members.filter(
    ({ membership, userId }) => membership === 'join' && agentIds.includes(userId)
  );

  const readersText: Record<RoomReaders, string> = {
    anyone: t('Room.access.anyone'),
    anyone_joins: t('Room.access.anyone_joins'),
    space_joins: t('Room.access.space_joins'),
    servers: personName
      ? t('Room.access.servers_direct', { name: personName })
      : t('Room.access.servers'),
    people: personName
      ? t('Room.access.people_direct', { name: personName })
      : t('Room.access.people'),
  };

  if (agents.length > 0) {
    readersText.servers = t('Room.access.servers_agents');
    readersText.people = t('Room.access.people_agents');
  }

  if (notes) readersText.people = t('SelfChat.readers');

  let joining = t('Room.access.join_invite');
  if (joinRule === JoinRule.Public) joining = t('Room.access.join_public');
  if (readers === 'space_joins') joining = t('Room.access.join_space');
  if (joinRule === JoinRule.Knock) joining = t('Room.access.join_ask');

  // One reading of the history rule for the whole app: what an invite says is said here too.
  const earlierKey = readInviteFacts(room, undefined).find(({ key }) => HISTORY_KEYS[key])?.key;
  const earlier = t(HISTORY_KEYS[earlierKey ?? ''] ?? 'Room.access.history_some');

  const shown = servers.slice(0, SHOWN_SERVERS).join(', ');
  const more = servers.length - SHOWN_SERVERS;
  const stored =
    more > 0 ? t('Room.access.stored_more', { servers: shown, count: more }) : shown || undefined;

  return {
    icon: READER_ICONS[readers],
    summary: readersText[readers],
    rows: [
      // Nobody joins one's own notes.
      ...(notes
        ? []
        : [
            { label: t('Room.access.join'), text: joining },
            { label: t('Room.access.history'), text: earlier },
          ]),
      {
        label: t('Room.access.encryption'),
        text: encrypted ? t('Room.access.encrypted') : t('Room.access.not_encrypted'),
      },
      ...(agents.length > 0
        ? [
            {
              label: t('Room.access.agents'),
              text: [
                t('Room.access.agents_text', {
                  names: agents.map(({ name }) => name).join(', '),
                }),
                agentManager && encrypted && !directory.some(({ reads }) => reads)
                  ? t('Reading.encrypted')
                  : '',
              ]
                .filter(Boolean)
                .join(' '),
            },
          ]
        : []),
      ...(stored ? [{ label: t('Room.access.stored'), text: stored }] : []),
    ],
  };
};

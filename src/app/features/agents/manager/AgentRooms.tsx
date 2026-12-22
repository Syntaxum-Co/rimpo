import React, { useId, useState } from 'react';
import { Box, Button, Input, Switch, Text, TextArea } from 'folds';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import { RoomRowAvatar } from '../../../pages/client/phone/chrome/RoomRowAvatar';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { SequenceCardStyle } from '../../settings/styles.css';
import type { ManagedAgent } from '../agentManagerApi';
import { roomNotes } from '../encryption/encryptionData';
import {
  MAX_AGENT_ROOMS,
  MAX_ROOM_SENDERS,
  validPeople,
  withPeople,
  withRoom,
  worksInEncryptedRooms,
} from '../managedAgent';
import { PROVIDER_NAMES } from '../providers';
import { useRoomCandidates } from '../useRoomCandidates';
import { roomNoteText } from './copy';
import * as css from './agentForm.css';

const ROOM_ID = /^![^\s/]+$/;

type PeopleProps = { people: string[]; onChange: (people: string[]) => void };

/** Who may call the agent in a room, one address per line. */
function People({ people, onChange }: PeopleProps) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState(people.join('\n'));
  const valid = validPeople(people);
  return (
    <Box direction="Column" gap="100">
      <Text as="label" htmlFor={id} size="L400">
        {t('Pages.agentManager.people')}
      </Text>
      <TextArea
        id={id}
        value={text}
        rows={Math.min(8, Math.max(3, people.length))}
        variant="Background"
        outlined
        spellCheck={false}
        aria-invalid={!valid}
        aria-describedby={`${id}-note`}
        onChange={(event) => {
          setText(event.currentTarget.value);
          onChange(
            Array.from(new Set(event.currentTarget.value.split(/[\s,]+/).filter((item) => item)))
          );
        }}
      />
      <span id={`${id}-note`} className={valid ? css.note : css.problem}>
        {t(valid ? 'Pages.agentManager.people_helper' : 'Pages.agentManager.people_error', {
          count: MAX_ROOM_SENDERS,
        })}
      </span>
    </Box>
  );
}

type RoomsProps = {
  draft: ManagedAgent;
  base: ManagedAgent;
  edit: (change: (agent: ManagedAgent) => ManagedAgent) => void;
};

/** The rooms where people can call an agent, and who can in each. */
export function AgentRooms({ draft, base, edit }: RoomsProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const addId = useId();
  const candidates = useRoomCandidates(draft, base);
  const [choosing, setChoosing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [newRoom, setNewRoom] = useState('');
  const [newRoomError, setNewRoomError] = useState(false);
  const count = Object.keys(draft.rooms).length;
  const full = count >= MAX_AGENT_ROOMS;

  const toggle = async (roomId: string, on: boolean) => {
    if (!on) {
      edit((agent) => withRoom(agent, roomId, undefined));
      return;
    }
    // Everyone in the room may call the agent; the room's members may still be loading.
    const room = mx.getRoom(roomId);
    await room?.loadMembersIfNeeded().catch(() => undefined);
    const members = room?.getJoinedMembers().map(({ userId }) => userId) ?? [];
    edit((agent) => withRoom(agent, roomId, members));
  };

  const addRoom = () => {
    const roomId = newRoom.trim();
    if (!ROOM_ID.test(roomId)) {
      setNewRoomError(true);
      return;
    }
    // Nobody here knows its members, so the people are typed in next.
    if (!draft.rooms[roomId]) edit((agent) => withPeople(agent, roomId, []));
    setChoosing(roomId);
    setNewRoom('');
    setNewRoomError(false);
    setAdding(false);
  };

  const emptyText = () => {
    if (!draft.matrix_user_id) return t('Phone.manage.rooms_need_account');
    return t(
      worksInEncryptedRooms(draft)
        ? 'Phone.manage.rooms_empty_encrypted'
        : 'Phone.manage.rooms_empty',
      { account: draft.matrix_user_id }
    );
  };

  return (
    <Box direction="Column" gap="200">
      <Text size="L400">{t('Phone.manage.rooms')}</Text>
      <span className={css.note}>
        {count > 0
          ? t('Phone.manage.rooms_shared', { provider: PROVIDER_NAMES[draft.provider] })
          : t('Phone.manage.rooms_none')}
        {!worksInEncryptedRooms(draft) && ` ${t('Pages.agentEncryption.rooms_hint')}`}
      </span>
      {full && <Text size="T300">{t('Phone.manage.rooms_limit', { count: MAX_AGENT_ROOMS })}</Text>}
      {candidates.length === 0 && <Text size="T300">{emptyText()}</Text>}
      <Box direction="Column" gap="100">
        {candidates.map((roomId) => {
          const policy = draft.rooms[roomId];
          const name = label(roomId);
          const people = policy?.allowed_senders ?? [];
          const notes = roomNotes(draft, roomId, !!mx.getRoom(roomId)?.hasEncryptionStateEvent());
          return (
            <SequenceCard
              key={roomId}
              className={SequenceCardStyle}
              variant="SurfaceVariant"
              direction="Column"
              gap="300"
            >
              <SettingTile
                before={<RoomRowAvatar roomId={roomId} size={32} />}
                title={name}
                description={roomNoteText(t, notes, people.length)}
                after={
                  <Switch
                    variant="Primary"
                    aria-label={name}
                    value={!!policy}
                    disabled={full && !policy}
                    onChange={(on) => toggle(roomId, on)}
                  />
                }
              >
                {policy && (
                  <button
                    type="button"
                    className={css.linkButton}
                    aria-expanded={choosing === roomId}
                    onClick={() => setChoosing(choosing === roomId ? undefined : roomId)}
                  >
                    {t(
                      choosing === roomId
                        ? 'Pages.agentManager.people_done'
                        : 'Pages.agentManager.people_edit'
                    )}
                  </button>
                )}
              </SettingTile>
              {policy && choosing === roomId && (
                <People
                  people={people}
                  onChange={(next) => edit((agent) => withPeople(agent, roomId, next))}
                />
              )}
              {policy && choosing !== roomId && !validPeople(people) && (
                <span className={css.problem}>
                  {t('Pages.agentManager.people_error', { count: MAX_ROOM_SENDERS })}
                </span>
              )}
            </SequenceCard>
          );
        })}
      </Box>
      {!full && !adding && (
        <button type="button" className={css.linkButton} onClick={() => setAdding(true)}>
          {t('Pages.agentManager.room_add')}
        </button>
      )}
      {!full && adding && (
        <Box direction="Column" gap="100">
          <Text as="label" htmlFor={addId} size="L400">
            {t('Pages.agentManager.room_add')}
          </Text>
          <Box gap="200">
            <Box grow="Yes" direction="Column">
              <Input
                id={addId}
                value={newRoom}
                variant="Background"
                radii="300"
                outlined
                spellCheck={false}
                aria-invalid={newRoomError}
                aria-describedby={`${addId}-note`}
                onChange={(event) => {
                  setNewRoom(event.currentTarget.value);
                  setNewRoomError(false);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  addRoom();
                }}
              />
            </Box>
            <Button type="button" radii="300" variant="Secondary" fill="Soft" onClick={addRoom}>
              <Text size="B400">{t('Pages.agentManager.add')}</Text>
            </Button>
          </Box>
          <span id={`${addId}-note`} className={newRoomError ? css.problem : css.note}>
            {t(
              newRoomError
                ? 'Pages.agentManager.room_id_error'
                : 'Pages.agentManager.room_add_helper'
            )}
          </span>
        </Box>
      )}
    </Box>
  );
}

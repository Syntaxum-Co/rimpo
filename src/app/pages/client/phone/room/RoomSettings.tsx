import React, { useCallback, useState } from 'react';
import { EventType, HistoryVisibility, JoinRule } from 'matrix-js-sdk';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useSpaceOptionally } from '../../../../hooks/useSpace';
import { useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useStateEvent } from '../../../../hooks/useStateEvent';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { StateEvent } from '../../../../../types/matrix/room';
import {
  knockRestrictedSupported,
  knockSupported,
  restrictedSupported,
} from '../../../../utils/matrix';
import type { ExtendedJoinRules } from '../../../../components/JoinRulesSwitcher';
import {
  joinRuleOptions,
  ROOM_ENC_ALGO,
  useSetRoomJoinRule,
} from '../../../../features/common-settings/general';
import { ConfirmSheet, FormScreen, PickerSheet, Section, TextEditSheet, ValueRow } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { roomInfoPathOfSettings, rolesPath } from '../data/roomInfo';
import { failureKey } from '../data/native';
import { RowIcon } from '../settings/common';
import { hero } from '../settings/settings.css';
import { RoomPhoto } from './RoomPhoto';
import { WorkSourcesSection } from './WorkSourcesSection';

// Matrix room names are short labels; the server enforces its own limit too.
const MAX_NAME = 255;

const JOIN_RULE_LABELS: Record<ExtendedJoinRules, { label: string; description: string }> = {
  [JoinRule.Invite]: {
    label: 'Phone.create.access_private',
    description: 'Phone.create.access_private_text',
  },
  [JoinRule.Knock]: {
    label: 'Phone.roomSettings.access_knock',
    description: 'Phone.roomSettings.access_knock_text',
  },
  [JoinRule.Restricted]: {
    label: 'Phone.create.access_space',
    description: 'Phone.create.access_space_text',
  },
  knock_restricted: {
    label: 'Phone.roomSettings.access_knock_space',
    description: 'Phone.roomSettings.access_knock_space_text',
  },
  [JoinRule.Public]: {
    label: 'Phone.create.access_public',
    description: 'Phone.create.access_public_text',
  },
  // Not offered; a room that uses it shows as invite-only.
  [JoinRule.Private]: {
    label: 'Phone.create.access_private',
    description: 'Phone.create.access_private_text',
  },
};

const HISTORY_CHOICES = [
  HistoryVisibility.Shared,
  HistoryVisibility.Invited,
  HistoryVisibility.Joined,
  HistoryVisibility.WorldReadable,
];

const HISTORY_LABELS: Record<HistoryVisibility, string> = {
  [HistoryVisibility.Shared]: 'Phone.roomSettings.history_shared',
  [HistoryVisibility.Invited]: 'Phone.roomSettings.history_invited',
  [HistoryVisibility.Joined]: 'Phone.roomSettings.history_joined',
  [HistoryVisibility.WorldReadable]: 'Phone.roomSettings.history_world',
};

type Sheet = 'name' | 'topic' | 'access' | 'history' | 'encryption';

/**
 * Room settings, pushed from Room info: name, topic, who can join, message history and
 * encryption, each changed in a sheet with Cinny's state events. Rows the account's power
 * level does not allow show their value only; the server decides either way.
 */
export function RoomSettings() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const space = useSpaceOptionally();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const back = usePhoneBack(roomInfoPathOfSettings(pathname));
  const name = useRoomName(room);
  const topic = useRoomTopic(room);
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const setJoinRule = useSetRoomJoinRule();
  const access: ExtendedJoinRules =
    useStateEvent(room, StateEvent.RoomJoinRules)?.getContent().join_rule ?? JoinRule.Invite;
  const history: HistoryVisibility =
    useStateEvent(room, StateEvent.RoomHistoryVisibility)?.getContent().history_visibility ??
    HistoryVisibility.Shared;
  const encrypted =
    useStateEvent(room, StateEvent.RoomEncryption)?.getContent().algorithm === ROOM_ENC_ALGO;
  const [sheet, setSheet] = useState<Sheet>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<{ row: Sheet; message: string }>();

  const myUserId = mx.getSafeUserId();
  const can = (event: StateEvent) => permissions.stateEvent(event, myUserId);
  const version = room.getVersion();
  // Cinny's choices for the room; the current rule stays listed even where it is not offered.
  const accessChoices = joinRuleOptions({
    knock: knockSupported(version),
    restricted: restrictedSupported(version),
    knockRestricted: knockRestrictedSupported(version),
    inSpace: !!space,
  });
  if (!accessChoices.includes(access)) accessChoices.push(access);

  const closeSheet = useCallback(() => {
    if (busy) return;
    setSheet(undefined);
    setError(undefined);
  }, [busy]);

  const open = (row: Sheet) => {
    setError(undefined);
    setFailed(undefined);
    setSheet(row);
  };

  // Text sheets keep their field on failure; pickers close and show the failure on the row.
  const save = (row: Sheet, action: () => Promise<unknown>, inSheet = true) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    if (!inSheet) setSheet(undefined);
    action().then(
      () => {
        setBusy(false);
        setSheet(undefined);
      },
      (failure) => {
        setBusy(false);
        const message = t(failureKey(failure));
        if (inSheet) setError(message);
        else setFailed({ row, message });
      }
    );
  };

  const rowError = (row: Sheet) => (failed?.row === row ? failed.message : undefined);

  return (
    <FormScreen title={t('Phone.roomSettings.title')} onBack={back}>
      {/* A direct message shows the other person's picture, not the room's. */}
      {!direct && (
        <div className={hero}>
          <RoomPhoto room={room} />
        </div>
      )}
      <Section title={t('Phone.roomSettings.about')}>
        <ValueRow
          leading={<RowIcon src={Icons.Pencil} />}
          title={t('Phone.create.name')}
          value={name}
          onClick={can(StateEvent.RoomName) ? () => open('name') : undefined}
        />
        <ValueRow
          leading={<RowIcon src={Icons.Info} />}
          title={t('Phone.create.topic')}
          value={topic || t('Phone.roomSettings.no_topic')}
          onClick={can(StateEvent.RoomTopic) ? () => open('topic') : undefined}
        />
      </Section>
      <Section title={t('Phone.roomSettings.privacy')}>
        <ValueRow
          leading={<RowIcon src={Icons.User} />}
          title={t('Phone.create.access')}
          value={t((JOIN_RULE_LABELS[access] ?? JOIN_RULE_LABELS[JoinRule.Invite]).label)}
          error={rowError('access')}
          onClick={can(StateEvent.RoomJoinRules) ? () => open('access') : undefined}
        />
        <ValueRow
          leading={<RowIcon src={Icons.RecentClock} />}
          title={t('Phone.roomSettings.history')}
          value={t(HISTORY_LABELS[history] ?? HISTORY_LABELS[HistoryVisibility.Shared])}
          error={rowError('history')}
          onClick={can(StateEvent.RoomHistoryVisibility) ? () => open('history') : undefined}
        />
        <ValueRow
          leading={<RowIcon src={Icons.Lock} />}
          title={t('Phone.roomInfo.encryption')}
          value={
            encrypted
              ? t('Phone.roomInfo.encrypted_text')
              : t('Phone.roomSettings.encryption_off_short')
          }
          onClick={
            !encrypted && can(StateEvent.RoomEncryption) ? () => open('encryption') : undefined
          }
        />
        <ValueRow
          leading={<RowIcon src={Icons.ShieldUser} />}
          title={t('Phone.roles.title')}
          value={t('Phone.roles.summary')}
          onClick={() => navigate(rolesPath(pathname))}
        />
      </Section>
      <WorkSourcesSection />

      <TextEditSheet
        open={sheet === 'name'}
        title={t('Phone.create.name')}
        initial={name}
        maxLength={MAX_NAME}
        error={error}
        busy={busy}
        busyLabel={t('Phone.roomSettings.saving')}
        doneLabel={t('Phone.roomSettings.save')}
        onDone={(value) => {
          const next = value.trim();
          if (!next || next === name) {
            setSheet(undefined);
            return;
          }
          save('name', () => mx.sendStateEvent(room.roomId, EventType.RoomName, { name: next }));
        }}
        onClose={closeSheet}
      />
      <TextEditSheet
        open={sheet === 'topic'}
        title={t('Phone.create.topic')}
        initial={topic ?? ''}
        error={error}
        busy={busy}
        busyLabel={t('Phone.roomSettings.saving')}
        doneLabel={t('Phone.roomSettings.save')}
        onDone={(value) => {
          const next = value.trim();
          if (next === (topic ?? '')) {
            setSheet(undefined);
            return;
          }
          save('topic', () => mx.sendStateEvent(room.roomId, EventType.RoomTopic, { topic: next }));
        }}
        onClose={closeSheet}
      />
      <PickerSheet
        open={sheet === 'access'}
        title={t('Phone.create.access')}
        options={accessChoices.map((value) => ({
          value,
          label: t(JOIN_RULE_LABELS[value].label),
          description: t(JOIN_RULE_LABELS[value].description),
        }))}
        selected={access}
        onSelect={(value) => {
          if (value === access) {
            setSheet(undefined);
            return;
          }
          save('access', () => setJoinRule(value), false);
        }}
        onClose={closeSheet}
      />
      <PickerSheet
        open={sheet === 'history'}
        title={t('Phone.roomSettings.history')}
        options={HISTORY_CHOICES.map((value) => ({ value, label: t(HISTORY_LABELS[value]) }))}
        selected={history}
        onSelect={(value) => {
          if (value === history) {
            setSheet(undefined);
            return;
          }
          save(
            'history',
            () =>
              mx.sendStateEvent(room.roomId, EventType.RoomHistoryVisibility, {
                history_visibility: value,
              }),
            false
          );
        }}
        onClose={closeSheet}
      />
      <ConfirmSheet
        open={sheet === 'encryption'}
        title={t('Phone.roomSettings.encrypt_title')}
        text={t('Phone.roomSettings.encrypt_text')}
        error={error}
        action={t('Phone.roomSettings.encrypt')}
        busyAction={t('Phone.roomSettings.saving')}
        busy={busy}
        onConfirm={() =>
          save('encryption', () =>
            mx.sendStateEvent(room.roomId, EventType.RoomEncryption, {
              algorithm: ROOM_ENC_ALGO,
            })
          )
        }
        onClose={closeSheet}
      />
    </FormScreen>
  );
}

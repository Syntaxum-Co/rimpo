import React, { FormEvent, useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAlive } from '../../../../hooks/useAlive';
import { useCapabilities } from '../../../../hooks/useCapabilities';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { createRoom, CreateRoomAccess } from '../../../../components/create-room';
import { RoomType, StateEvent } from '../../../../../types/matrix/room';
import { getCanonicalAliasOrRoomId, getMxIdServer } from '../../../../utils/matrix';
import { getSpaceLobbyPath, getSpaceRoomPath } from '../../../pathUtils';
import {
  FormScreen,
  MultilineField,
  PickerOption,
  PickerSheet,
  Section,
  SwitchRow,
  TextField,
  ValueRow,
} from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { useSpaceGraph } from '../hooks/useSpaceGraph';
import { usePhoneEntry } from '../state';
import { createAccessChoices, createRequest, failureKey } from '../data/native';
import * as css from './create.css';

type Kind = 'room' | 'space';

// Translation keys of each access choice, for rooms and for spaces.
const ACCESS_LABELS: Record<CreateRoomAccess, { label: string; description: string }> = {
  [CreateRoomAccess.Private]: {
    label: 'Phone.create.access_private',
    description: 'Phone.create.access_private_text',
  },
  [CreateRoomAccess.Restricted]: {
    label: 'Phone.create.access_space',
    description: 'Phone.create.access_space_text',
  },
  [CreateRoomAccess.Public]: {
    label: 'Phone.create.access_public',
    description: 'Phone.create.access_public_text',
  },
};

// How long a new room waits for its space link to sync before it opens anyway.
const LINK_WAIT_MS = 8000;

// The space picker's value for "no space" (the room lands in Other rooms).
const NO_SPACE = 'none';

const TEXT: Record<Kind, { title: string; action: string; busy: string }> = {
  room: {
    title: 'Phone.new.room',
    action: 'Phone.create.create_room',
    busy: 'Phone.create.creating',
  },
  space: {
    title: 'Phone.create.new_space',
    action: 'Phone.create.create_space',
    busy: 'Phone.create.creating',
  },
};

// Matrix room names are short labels; Cinny's form sets no limit, the server enforces its own.
const MAX_NAME = 255;

/**
 * New room or new space, as Cinny's create forms: name, topic, who can join, an address for
 * public ones and, for rooms, encryption. Advanced options (room version, knocking, extra
 * creators) keep Cinny's defaults. The new room replaces this screen; a new space opens its
 * lobby in its place.
 */
export function CreateRoom({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const navigate = useNavigate();
  const { navigateRoom } = useRoomNavigate();
  const back = usePhoneBack();
  const roomVersions = useCapabilities()['m.room_versions'];
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const graph = useSpaceGraph();
  const [entry] = usePhoneEntry();
  // The top-level spaces this person may add rooms to.
  const spaces =
    kind === 'room'
      ? graph.topLevelSpaces.filter((id) =>
          mx.getRoom(id)?.currentState.maySendStateEvent(StateEvent.SpaceChild, mx.getSafeUserId())
        )
      : [];
  // A room made while a space is open in Conversations goes into that space, open to its members.
  // A space's lobby names its space; otherwise the one open in Conversations.
  const [searchParams] = useSearchParams();
  const asked = searchParams.get('space') ?? (entry.kind === 'space' ? entry.spaceId : undefined);
  const [parentId, setParentId] = useState<string>(() =>
    asked && spaces.includes(asked) ? asked : NO_SPACE
  );
  const [spacePicker, setSpacePicker] = useState(false);
  const closeSpacePicker = useCallback(() => setSpacePicker(false), []);
  const parent = parentId === NO_SPACE ? undefined : mx.getRoom(parentId) ?? undefined;
  const [access, setAccess] = useState(
    parentId === NO_SPACE ? CreateRoomAccess.Private : CreateRoomAccess.Restricted
  );
  const [address, setAddress] = useState('');
  const [encryption, setEncryption] = useState(false);
  const [picker, setPicker] = useState(false);
  const [nameMissing, setNameMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const closePicker = useCallback(() => setPicker(false), []);
  const text = TEXT[kind];
  const server = getMxIdServer(mx.getSafeUserId()) ?? '';

  const options: PickerOption<CreateRoomAccess>[] = createAccessChoices(!!parent).map((value) => ({
    value,
    label: t(ACCESS_LABELS[value].label),
    description: t(ACCESS_LABELS[value].description),
  }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const request = createRequest({ name, topic, access, encryption, address });
    if (!request) {
      setNameMissing(true);
      return;
    }
    setBusy(true);
    setError(undefined);
    createRoom(mx, {
      ...request,
      version: roomVersions?.default ?? '1',
      type: kind === 'space' ? RoomType.Space : undefined,
      parent,
      encryption: kind === 'space' ? false : request.encryption,
      knock: false,
      allowFederation: true,
    }).then(
      (roomId) => {
        if (!alive()) return;
        if (kind === 'space') {
          navigate(getSpaceLobbyPath(getCanonicalAliasOrRoomId(mx, roomId)), { replace: true });
        } else if (parent) {
          // Open it inside its space once the space's link to it has synced; the home route
          // only shows rooms in no space.
          const parentRoom = parent;
          const linked = () =>
            !!mx.getRoom(roomId) &&
            !!parentRoom.currentState.getStateEvents(StateEvent.SpaceChild, roomId);
          const started = Date.now();
          const go = () => {
            if (!alive()) return;
            if (!linked() && Date.now() - started < LINK_WAIT_MS) {
              window.setTimeout(go, 200);
              return;
            }
            navigate(
              getSpaceRoomPath(
                getCanonicalAliasOrRoomId(mx, parentRoom.roomId),
                getCanonicalAliasOrRoomId(mx, roomId)
              ),
              { replace: true }
            );
          };
          go();
        } else {
          navigateRoom(roomId, undefined, { replace: true });
        }
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  return (
    <FormScreen title={t(text.title)} onBack={back}>
      <form onSubmit={submit} noValidate>
        <Section>
          <TextField
            label={t('Phone.create.name')}
            value={name}
            maxLength={MAX_NAME}
            error={nameMissing ? t('Phone.create.name_missing') : undefined}
            onChange={(value) => {
              setName(value);
              setNameMissing(false);
            }}
            autoFocus
          />
          <MultilineField
            label={t('Phone.create.topic')}
            helper={t('Phone.create.optional')}
            value={topic}
            onChange={setTopic}
          />
        </Section>
        <Section>
          {spaces.length > 0 && (
            <ValueRow
              title={t('Phone.create.space')}
              value={parent?.name ?? t('Phone.create.space_none')}
              onClick={() => setSpacePicker(true)}
            />
          )}
          <ValueRow
            title={t('Phone.create.access')}
            value={t(ACCESS_LABELS[access].label)}
            onClick={() => setPicker(true)}
          />
          {access === CreateRoomAccess.Public && (
            <TextField
              label={t('Phone.create.address')}
              value={address}
              placeholder={t('Phone.create.address_placeholder')}
              helper={t('Phone.create.address_helper', {
                address: `#${address.trim().replace(/ /g, '-') || '…'}:${server}`,
              })}
              onChange={setAddress}
              verbatim
            />
          )}
          {kind === 'room' && access !== CreateRoomAccess.Public && (
            <SwitchRow
              title={t('Phone.create.encryption')}
              subtitle={t('Phone.create.encryption_text')}
              checked={encryption}
              disabled={busy}
              onChange={setEncryption}
            />
          )}
        </Section>
        <div className={css.actions}>
          {error && (
            <p role="alert" className={css.failure}>
              {error}
            </p>
          )}
          <button type="submit" className={css.primaryAction} aria-disabled={busy || undefined}>
            {busy ? t(text.busy) : t(text.action)}
          </button>
        </div>
      </form>
      <PickerSheet
        open={picker}
        title={t('Phone.create.access')}
        options={options}
        selected={access}
        onSelect={(value) => {
          setAccess(value);
          setPicker(false);
        }}
        onClose={closePicker}
      />
      <PickerSheet
        open={spacePicker}
        title={t('Phone.create.space')}
        options={[
          ...spaces.map((id) => ({ value: id, label: mx.getRoom(id)?.name ?? id })),
          {
            value: NO_SPACE,
            label: t('Phone.create.space_none'),
            description: t('Phone.create.space_none_text'),
          },
        ]}
        selected={parentId}
        onSelect={(value) => {
          setParentId(value);
          if (value === NO_SPACE && access === CreateRoomAccess.Restricted) {
            setAccess(CreateRoomAccess.Private);
          }
          if (value !== NO_SPACE && access === CreateRoomAccess.Private) {
            setAccess(CreateRoomAccess.Restricted);
          }
          setSpacePicker(false);
        }}
        onClose={closeSpacePicker}
      />
    </FormScreen>
  );
}

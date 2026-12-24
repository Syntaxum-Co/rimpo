import React, { useCallback, useState } from 'react';
import { Avatar, Box, Button, Icon, Spinner, Text, as, toRem } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { IRoomCreateContent, Membership, StateEvent } from '../../../types/matrix/room';
import { getMemberDisplayName, getStateEvent } from '../../utils/room';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { RoomAvatar } from '../room-avatar';
import { nameInitials } from '../../utils/common';
import { useRoomAvatar, useRoomName, useRoomTopic } from '../../hooks/useRoomMeta';
import { mDirectAtom } from '../../state/mDirectList';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { usePowerLevels } from '../../hooks/usePowerLevels';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { NotesFace } from '../../features/notes/NotesFace';
import { useIsNotes } from '../../features/notes/useNotes';
import { UserAvatar } from '../user-avatar';
import { Icons } from '../../icons';
import { InviteUserPrompt } from '../invite-user-prompt';

export type RoomIntroProps = {
  room: Room;
};

export const RoomIntro = as<'div', RoomIntroProps>(({ room, ...props }, ref) => {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { navigateRoom } = useRoomNavigate();
  const mDirects = useAtomValue(mDirectAtom);
  const [invitePrompt, setInvitePrompt] = useState(false);

  const createEvent = getStateEvent(room, StateEvent.RoomCreate);
  const direct = mDirects.has(room.roomId);
  const dmUserId = direct ? room.guessDMUserId() : undefined;
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const canInvite = permissions.action('invite', mx.getSafeUserId());
  const avatarMxc = useRoomAvatar(room, direct);
  const notes = useIsNotes(room.roomId);
  const name = useRoomName(room);
  const topic = useRoomTopic(room);
  const avatarHttpUrl = avatarMxc ? mxcUrlToHttp(mx, avatarMxc, useAuthentication) : undefined;

  const createContent = createEvent?.getContent<IRoomCreateContent>();
  const ts = createEvent?.getTs();
  const creatorId = createEvent?.getSender();
  const creatorName =
    creatorId && (getMemberDisplayName(room, creatorId) ?? getMxIdLocalPart(creatorId));
  const prevRoomId = createContent?.predecessor?.room_id;

  const [prevRoomState, joinPrevRoom] = useAsyncCallback(
    useCallback(async (roomId: string) => mx.joinRoom(roomId), [mx])
  );

  if (notes) {
    return (
      <Box direction="Column" grow="Yes" gap="500" {...props} ref={ref}>
        <Box>
          <Avatar size="500" radii="Pill">
            <NotesFace />
          </Avatar>
        </Box>
        <Box direction="Column" gap="100" style={{ maxWidth: toRem(480) }}>
          <Text size="H3" priority="500">
            {t('SelfChat.title')}
          </Text>
          <Text size="T400" priority="400" style={{ textWrap: 'pretty' }}>
            {t('SelfChat.intro')}
          </Text>
        </Box>
      </Box>
    );
  }

  return (
    <Box direction="Column" grow="Yes" gap="500" {...props} ref={ref}>
      <Box>
        <Avatar size="500" radii={dmUserId ? 'Pill' : undefined}>
          {dmUserId ? (
            <UserAvatar userId={dmUserId} src={avatarHttpUrl ?? undefined} alt={name} />
          ) : (
            <RoomAvatar
              roomId={room.roomId}
              src={avatarHttpUrl ?? undefined}
              alt={name}
              renderFallback={() => <Text size="H2">{nameInitials(name)}</Text>}
            />
          )}
        </Avatar>
      </Box>
      <Box direction="Column" gap="300">
        <Box direction="Column" gap="100">
          <Text size="H3" priority="500">
            {name}
          </Text>
          <Text size="T400" priority="400">
            {topic || (direct ? t('Room.intro.direct', { name }) : t('Room.intro.room', { name }))}
          </Text>
          {!direct && creatorName && ts && (
            <Text size="T200" priority="300">
              {t('Room.intro.created', {
                name: creatorName,
                date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(ts),
              })}
            </Text>
          )}
        </Box>
        <Box gap="200" wrap="Wrap">
          {/* A direct chat is between two people: adding someone stays in the room menu. */}
          {!direct && canInvite && (
            <Button
              onClick={() => setInvitePrompt(true)}
              variant="Primary"
              fill="Soft"
              size="300"
              radii="300"
              before={<Icon size="100" src={Icons.UserPlus} />}
            >
              <Text size="B300">{t('Room.intro.invite')}</Text>
            </Button>
          )}

          {invitePrompt && (
            <InviteUserPrompt room={room} requestClose={() => setInvitePrompt(false)} />
          )}
          {typeof prevRoomId === 'string' &&
            (mx.getRoom(prevRoomId)?.getMyMembership() === Membership.Join ? (
              <Button
                onClick={() => navigateRoom(prevRoomId, createContent?.predecessor?.event_id)}
                variant="Primary"
                size="300"
                fill="Soft"
                radii="300"
              >
                <Text size="B300">{t('Room.intro.open_old')}</Text>
              </Button>
            ) : (
              <Button
                onClick={() => joinPrevRoom(prevRoomId)}
                variant="Primary"
                size="300"
                fill="Soft"
                radii="300"
                disabled={prevRoomState.status === AsyncStatus.Loading}
                after={
                  prevRoomState.status === AsyncStatus.Loading ? (
                    <Spinner size="50" variant="Primary" fill="Soft" />
                  ) : undefined
                }
              >
                <Text size="B300">{t('Room.intro.join_old')}</Text>
              </Button>
            ))}
        </Box>
      </Box>
    </Box>
  );
});

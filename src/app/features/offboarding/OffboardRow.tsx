import React, { useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { ActionRow } from '../../pages/client/phone/conversations/RoomActionsSheet';
import { getMxIdLocalPart } from '../../utils/matrix';
import { getMemberDisplayName } from '../../utils/room';
import { OffboardSheet } from './OffboardSheet';
import { useMayOffboard, useProfileSpace } from './useOffboardSpace';

type RowProps = { room: Room; userId: string };

function Row({ room, space, userId }: RowProps & { space: Room }) {
  const { t } = useTranslation();
  const may = useMayOffboard(space, userId);
  const [name, setName] = useState<string>();
  return (
    <>
      {may && (
        <ActionRow
          icon={Icons.LogOut}
          label={t('Offboarding.open_short')}
          critical
          onClick={() =>
            setName(getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId)
          }
        />
      )}
      {name !== undefined && (
        <OffboardSheet
          space={space}
          userId={userId}
          name={name}
          onClose={() => setName(undefined)}
        />
      )}
    </>
  );
}

/** In a phone profile opened from a space: remove the person from it and its rooms. */
export function OffboardRow({ room, userId }: RowProps) {
  const space = useProfileSpace(room);
  return space ? <Row key={space.roomId} room={room} space={space} userId={userId} /> : null;
}

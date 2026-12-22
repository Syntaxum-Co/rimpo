import React, { useState } from 'react';
import { Box, Button, Icon, Text } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { getMxIdLocalPart } from '../../utils/matrix';
import { getMemberDisplayName } from '../../utils/room';
import { OffboardDialog } from './OffboardDialog';
import { useMayOffboard, useProfileSpace } from './useOffboardSpace';

type ActionProps = { room: Room; userId: string };

function Action({ room, space, userId }: ActionProps & { space: Room }) {
  const { t } = useTranslation();
  const may = useMayOffboard(space, userId);
  const [name, setName] = useState<string>();
  return (
    <>
      {may && (
        <Box direction="Column" gap="100">
          <Button
            size="300"
            variant="Critical"
            fill="Soft"
            radii="300"
            before={<Icon size="50" src={Icons.LogOut} />}
            onClick={() =>
              setName(getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId)
            }
          >
            <Text size="B300" truncate>
              {t('Offboarding.open', { space: space.name })}
            </Text>
          </Button>
          {space === room && (
            <Text size="T200" priority="300">
              {t('Offboarding.open_note')}
            </Text>
          )}
        </Box>
      )}
      {/* Stays through its own effects on the profile, such as the person leaving this room. */}
      {name !== undefined && (
        <OffboardDialog
          space={space}
          userId={userId}
          name={name}
          onClose={() => setName(undefined)}
        />
      )}
    </>
  );
}

/** In a desktop profile opened from a space: remove the person from it and its rooms. */
export function OffboardAction({ room, userId }: ActionProps) {
  const space = useProfileSpace(room);
  return space ? <Action key={space.roomId} room={room} space={space} userId={userId} /> : null;
}

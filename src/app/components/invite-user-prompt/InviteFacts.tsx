import React from 'react';
import { Box, color, Text } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { readInviteFacts } from '../../utils/roomFacts';

type InviteFactsProps = {
  room: Room;
  /** The person to invite, once their full address is known. */
  userId?: string;
};

/**
 * What an invite to this room means, in plain words: which messages the person can read, and
 * whether another server gets a copy. Read from the room itself; the server still decides.
 */
export function InviteFacts({ room, userId }: InviteFactsProps) {
  const { t } = useTranslation();

  return (
    <Box direction="Column" gap="100" aria-live="polite" data-invite-facts>
      {readInviteFacts(room, userId).map(({ key, params, warning }) => (
        <Text
          key={key}
          size="T200"
          priority={warning ? '500' : '300'}
          style={warning && { color: color.Critical.Main }}
        >
          {t(key, params)}
        </Text>
      ))}
    </Box>
  );
}

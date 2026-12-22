import { Room } from 'matrix-js-sdk';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Icon, Text } from 'folds';
import { Icons } from '../../icons';
import { getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart } from '../../utils/matrix';

type MemberSpeakingProps = {
  room: Room;
  speakers: Set<string>;
};
export function MemberSpeaking({ room, speakers }: MemberSpeakingProps) {
  const { t } = useTranslation();
  const speakingNames = Array.from(speakers).map(
    (userId) => getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId
  );
  return (
    <Box alignItems="Center" gap="100">
      <Icon size="100" src={Icons.Mic} filled />
      <Text size="T200" truncate>
        {speakingNames.length <= 3
          ? t('Pages.call.speaking', {
              count: speakingNames.length,
              names: speakingNames.join(', '),
            })
          : t('Pages.call.speaking_more', {
              names: speakingNames.slice(0, 3).join(', '),
              count: speakingNames.length - 3,
            })}
      </Text>
    </Box>
  );
}

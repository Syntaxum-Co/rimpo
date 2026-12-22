import React, { useCallback } from 'react';
import { color, Text } from 'folds';
import { HistoryVisibility } from 'matrix-js-sdk';
import { RoomHistoryVisibilityEventContent } from 'matrix-js-sdk/lib/types';
import { useTranslation } from 'react-i18next';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../../room-settings/styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoom } from '../../../hooks/useRoom';
import { StateEvent } from '../../../../types/matrix/room';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { SettingsSelect } from '../../settings/SettingsSelect';
import { useStateEvent } from '../../../hooks/useStateEvent';
import { RoomPermissionsAPI } from '../../../hooks/useRoomPermissions';
import { failureKey } from '../../../pages/client/phone/data/native';

const VISIBILITY_KEYS: Record<HistoryVisibility, string> = {
  [HistoryVisibility.Shared]: 'Phone.roomSettings.history_shared',
  [HistoryVisibility.Invited]: 'Phone.roomSettings.history_invited',
  [HistoryVisibility.Joined]: 'Phone.roomSettings.history_joined',
  [HistoryVisibility.WorldReadable]: 'Phone.roomSettings.history_world',
};
const VISIBILITY_OPTIONS = Object.keys(VISIBILITY_KEYS) as HistoryVisibility[];

type RoomHistoryVisibilityProps = {
  permissions: RoomPermissionsAPI;
};
export function RoomHistoryVisibility({ permissions }: RoomHistoryVisibilityProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const room = useRoom();

  const canEdit = permissions.stateEvent(StateEvent.RoomHistoryVisibility, mx.getSafeUserId());

  const visibilityEvent = useStateEvent(room, StateEvent.RoomHistoryVisibility);
  const historyVisibility: HistoryVisibility =
    visibilityEvent?.getContent<RoomHistoryVisibilityEventContent>().history_visibility ??
    HistoryVisibility.Shared;

  const [submitState, submit] = useAsyncCallback(
    useCallback(
      async (visibility: HistoryVisibility) => {
        const content: RoomHistoryVisibilityEventContent = {
          history_visibility: visibility,
        };
        await mx.sendStateEvent(room.roomId, StateEvent.RoomHistoryVisibility as any, content);
      },
      [mx, room.roomId]
    )
  );
  const submitting = submitState.status === AsyncStatus.Loading;

  return (
    <SequenceCard
      className={SequenceCardStyle}
      variant="SurfaceVariant"
      direction="Column"
      gap="400"
    >
      <SettingTile
        title={t('Phone.roomSettings.history')}
        description={t('Pages.manage.history_hint')}
        after={
          <SettingsSelect
            label={t('Phone.roomSettings.history')}
            value={historyVisibility}
            options={VISIBILITY_OPTIONS.map((visibility) => ({
              value: visibility,
              label: t(VISIBILITY_KEYS[visibility]),
            }))}
            onChange={submit}
            disabled={!canEdit}
            busy={submitting}
          />
        }
      >
        {submitState.status === AsyncStatus.Error && (
          <Text style={{ color: color.Critical.Main }} size="T200">
            {t(failureKey(submitState.error))}
          </Text>
        )}
      </SettingTile>
    </SequenceCard>
  );
}

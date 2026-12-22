import { Room } from 'matrix-js-sdk';
import { Membership } from '../../../types/matrix/room';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMemberPowerCompare } from '../../hooks/useMemberPowerCompare';
import { usePowerLevels } from '../../hooks/usePowerLevels';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { useUserRoomProfileState } from '../../state/hooks/userRoomProfile';
import { isSpace } from '../../utils/room';

/** The space an open profile belongs to: the space itself, or the one its room was opened from. */
export const useProfileSpace = (room: Room): Room | undefined => {
  const mx = useMatrixClient();
  const spaceId = useUserRoomProfileState()?.spaceId;
  const space = isSpace(room) ? room : mx.getRoom(spaceId);
  return space?.getMyMembership() === Membership.Join && isSpace(space) ? space : undefined;
};

/** Whether this account can remove the person from the space: never itself, a peer or a superior. */
export const useMayOffboard = (space: Room, userId: string): boolean => {
  const me = useMatrixClient().getSafeUserId();
  const powerLevels = usePowerLevels(space);
  const creators = useRoomCreators(space);
  const permissions = useRoomPermissions(creators, powerLevels);
  const { hasMorePower } = useMemberPowerCompare(creators, powerLevels);
  return userId !== me && permissions.action('kick', me) && hasMorePower(me, userId);
};

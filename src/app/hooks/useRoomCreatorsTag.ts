import { MemberPowerTag } from '../../types/matrix/room';

const DEFAULT_TAG: MemberPowerTag = {
  name: 'Founder',
  color: '#2F6E9E',
};

export const useRoomCreatorsTag = (): MemberPowerTag => DEFAULT_TAG;

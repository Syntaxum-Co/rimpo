import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { JoinRule } from 'matrix-js-sdk';

export type ExtraJoinRules = 'knock_restricted';
export type ExtendedJoinRules = JoinRule | ExtraJoinRules;

type JoinRuleLabels = Record<ExtendedJoinRules, string>;
export const useRoomJoinRuleLabel = (): JoinRuleLabels => {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      [JoinRule.Invite]: t('Phone.create.access_private'),
      [JoinRule.Knock]: t('Phone.roomSettings.access_knock'),
      knock_restricted: t('Phone.roomSettings.access_knock_space'),
      [JoinRule.Restricted]: t('Phone.create.access_space'),
      [JoinRule.Public]: t('Phone.create.access_public'),
      [JoinRule.Private]: t('Phone.create.access_private'),
    }),
    [t]
  );
};

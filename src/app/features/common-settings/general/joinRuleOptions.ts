import { JoinRule } from 'matrix-js-sdk';
import type { ExtendedJoinRules } from '../../../components/JoinRulesSwitcher';

export type JoinRuleSupport = {
  /** The room version supports `knock`. */
  knock: boolean;
  /** The room version supports `restricted` (space members). */
  restricted: boolean;
  /** The room version supports `knock_restricted` (space members, or ask to join). */
  knockRestricted: boolean;
  /** The room is opened inside a space, so space-member rules have a space to point at. */
  inSpace: boolean;
};

/** The join rules Cinny's room settings offer for a room, in the order they are listed. */
export const joinRuleOptions = ({
  knock,
  restricted,
  knockRestricted,
  inSpace,
}: JoinRuleSupport): ExtendedJoinRules[] => {
  const rules: ExtendedJoinRules[] = [JoinRule.Invite];
  if (knock) rules.push(JoinRule.Knock);
  if (restricted && inSpace) rules.push(JoinRule.Restricted);
  if (knockRestricted && inSpace) rules.push('knock_restricted');
  rules.push(JoinRule.Public);
  return rules;
};

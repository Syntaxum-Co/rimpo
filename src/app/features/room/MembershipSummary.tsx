import React from 'react';
import { Icon, Text } from 'folds';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useNameList } from '../../hooks/useNameList';
import { getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart } from '../../utils/matrix';
import { fillSlots, slot } from '../../utils/fillSlots';
import { MembershipOutcome, summarizeMembership } from './membershipRuns';
import * as css from './MembershipSummary.css';

/** Literal keys, so the translation check can see every one. */
const OUTCOME_KEYS: Record<MembershipOutcome, string> = {
  joined: 'Room.membership.joined',
  visited: 'Room.membership.visited',
  returned: 'Room.membership.returned',
  invited: 'Room.membership.invited',
  asked: 'Room.membership.asked',
  left: 'Room.membership.left',
  declined: 'Room.membership.declined',
  uninvited: 'Room.membership.uninvited',
  removed: 'Room.membership.removed',
  banned: 'Room.membership.banned',
  unbanned: 'Room.membership.unbanned',
};

type MembershipSummaryProps = {
  room: Room;
  events: MatrixEvent[];
  open: boolean;
  onToggle: () => void;
};

/** A run of membership events in one line; a press shows or hides the events themselves. */
export function MembershipSummary({ room, events, open, onToggle }: MembershipSummaryProps) {
  const { t } = useTranslation();
  const nameList = useNameList();
  const outcomes = summarizeMembership(
    events.map((event) => ({
      userId: event.getStateKey() ?? '',
      senderId: event.getSender() ?? '',
      before: event.getPrevContent().membership,
      after: event.getContent().membership,
    }))
  );
  const nameOf = (userId: string) =>
    getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;

  return (
    <button type="button" className={css.Summary} aria-expanded={open} onClick={onToggle}>
      <Text as="span" size="T300" priority="300">
        {outcomes.map(({ outcome, userIds }, index) => (
          <React.Fragment key={outcome}>
            {index > 0 && ' · '}
            {fillSlots(t(OUTCOME_KEYS[outcome], { count: userIds.length, names: slot('names') }), {
              names: <b>{nameList(userIds.map(nameOf))}</b>,
            })}
          </React.Fragment>
        ))}{' '}
        <Icon
          className={css.Chevron}
          size="50"
          src={open ? Icons.ChevronTop : Icons.ChevronBottom}
        />
      </Text>
    </button>
  );
}

import React from 'react';
import classNames from 'classnames';
import type { Room } from 'matrix-js-sdk';
import { Icon } from 'folds';
import { Trans, useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { getMemberDisplayName } from '../../../utils/room';
import { getMxIdLocalPart } from '../../../utils/matrix';
import { useMinuteNow } from '../../../pages/client/phone/hooks/useMinuteNow';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { timeHourMinute } from '../../../utils/time';
import type { ApprovalNotice } from './approvalNotice';
import { RequestCard } from './ToolApprovals';
import { useAnsweredApproval, useApprovalLookup } from './usePendingApprovals';
import * as css from './Approvals.css';

type RoomApprovalProps = {
  room: Room;
  notice: ApprovalNotice;
  agentName: string;
  phone?: boolean;
};

/**
 * A call that needs an administrator, where it was asked for. Administrators get the whole
 * request from the Gateway and answer it here; everyone else sees what became of it.
 */
export function RoomApproval({ room, notice, agentName, phone }: RoomApprovalProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const now = useMinuteNow();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const answered = useAnsweredApproval(notice.id);
  const status = notice.status === 'pending' ? answered ?? 'pending' : notice.status;
  const over = notice.expiresAt <= now;
  const request = useApprovalLookup(notice.id, status === 'pending' && !over);

  if (request && request.room_id === room.roomId) {
    return (
      <div className={css.inRoom}>
        <RequestCard approval={request} agentName={agentName} phone={phone} as="div" hideRoom />
      </div>
    );
  }

  const own = notice.requester === mx.getUserId();
  // The connection's own name, for a request to create an issue through it.
  const issueIn = notice.automatic ? /^(.+): create issue$/.exec(notice.tool)?.[1] : undefined;
  const time = timeHourMinute(notice.expiresAt, hour24Clock);
  const outcome = () => {
    if (status === 'denied') return t('Pages.approvals.room_denied');
    if (status === 'approved') {
      return own && !over && !notice.automatic
        ? t('Pages.approvals.room_approved_own', { time })
        : t('Pages.approvals.room_approved');
    }
    if (over) return t('Pages.approvals.room_expired');
    return t(own ? 'Pages.approvals.room_waiting_own' : 'Pages.approvals.room_waiting', { time });
  };
  const icon = { pending: Icons.RecentClock, approved: Icons.Check, denied: Icons.Cross }[status];

  return (
    <div
      className={classNames(css.card, css.inRoom, css.notice)}
      data-approval-notice={status === 'pending' && over ? 'expired' : status}
    >
      <Icon
        className={classNames(
          css.noticeIcon,
          status === 'approved' && css.approved,
          status === 'denied' && css.failed
        )}
        size="100"
        src={icon}
      />
      <div>
        <p className={css.ask}>
          <Trans
            i18nKey={
              issueIn
                ? `Agents.outside.${own ? 'ask_issue_own' : 'ask_issue'}`
                : `Pages.approvals.${own ? 'ask_own' : 'ask'}`
            }
            values={{
              person:
                getMemberDisplayName(room, notice.requester) ??
                getMxIdLocalPart(notice.requester) ??
                notice.requester,
              tool: notice.tool,
              repository: issueIn,
            }}
            components={{ strong: <strong /> }}
            tOptions={{ interpolation: { escapeValue: false } }}
          />
        </p>
        <p className={css.quiet}>{outcome()}</p>
      </div>
    </div>
  );
}

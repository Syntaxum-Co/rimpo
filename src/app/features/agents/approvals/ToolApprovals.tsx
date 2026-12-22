import React, { useCallback, useState } from 'react';
import classNames from 'classnames';
import { Button, Spinner, Text } from 'folds';
import { Trans, useTranslation } from 'react-i18next';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { useMinuteNow } from '../../../pages/client/phone/hooks/useMinuteNow';
import { formatAgentTime } from '../../../pages/client/phone/data/agents';
import { RiseIn } from '../../../styles/Motion.css';
import { GatewayRequestError, requestWorkspaceGateway } from '../agentManagerApi';
import {
  actionKey,
  AuditLine,
  auditSubject,
  isConnected,
  issueDraft,
  minutesLeft,
  OUTCOMES,
  parameterLines,
  personName,
  serverArguments,
  ToolApproval,
} from './approvalData';
import { usePendingApprovals, useSettleApproval } from './usePendingApprovals';
import * as css from './Approvals.css';

const PAGE = 30;

type SectionProps = {
  phone?: boolean;
  /** The agents this screen already knows, to name them. */
  agents: { id: string; name: string }[];
};

type RequestCardProps = {
  approval: ToolApproval;
  agentName: string;
  phone?: boolean;
  /** In a list by default; on its own in a room. */
  as?: 'li' | 'div';
  /** In the room itself its name goes without saying. */
  hideRoom?: boolean;
};

/** One tool call, with everything it would do, and the decision. */
export function RequestCard({
  approval,
  agentName,
  phone,
  as: Tag = 'li',
  hideRoom,
}: RequestCardProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const roomLabel = useRoomLabel();
  const now = useMinuteNow();
  const settle = useSettleApproval();
  const [deciding, setDeciding] = useState<'approve' | 'deny'>();
  const [problem, setProblem] = useState<string>();
  const own = approval.requester === mx.getUserId();
  const issue = issueDraft(approval);
  const sent = serverArguments(approval);
  const parameters = issue ? [] : parameterLines(sent ?? approval.parameters);
  const connected = isConnected(approval);
  const reads = (approval.permissions ?? []).map((item) => item.replace(/^https:\/\//, ''));
  const hostsKey = () => {
    if (issue) return 'Agents.outside.sends';
    return sent ? 'Agents.outside.sends_call' : 'Pages.approvals.reads';
  };
  const left = minutesLeft(approval.expires_at, now);

  const decide = async (decision: 'approve' | 'deny') => {
    if (!agentManager || deciding) return;
    setDeciding(decision);
    setProblem(undefined);
    try {
      await requestWorkspaceGateway(mx, agentManager, `/approvals/${approval.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      settle(approval.id, decision === 'approve' ? 'approved' : 'denied');
    } catch (error) {
      const status = error instanceof GatewayRequestError ? error.status : 0;
      setProblem(
        t(status === 409 || status === 404 ? 'Pages.approvals.gone' : 'Pages.approvals.failed')
      );
      setDeciding(undefined);
    }
  };

  const action = (decision: 'approve' | 'deny') => (
    <Button
      className={phone ? css.actionPhone : undefined}
      size="400"
      radii="300"
      variant={decision === 'approve' ? 'Primary' : 'Secondary'}
      fill={decision === 'approve' ? 'Solid' : 'Soft'}
      aria-disabled={!!deciding}
      before={
        deciding === decision ? <Spinner size="100" variant="Secondary" fill="Soft" /> : undefined
      }
      onClick={() => decide(decision)}
    >
      <Text as="span" size="B400">
        {decision === 'approve' && t(issue ? 'Agents.outside.create' : 'Pages.approvals.approve')}
        {decision === 'deny' && t('Pages.approvals.deny')}
      </Text>
    </Button>
  );

  return (
    <Tag className={classNames(css.card, RiseIn)} data-approval={approval.id}>
      <p className={css.ask}>
        <Trans
          i18nKey={
            issue
              ? `Agents.outside.${own ? 'ask_issue_own' : 'ask_issue'}`
              : `Pages.approvals.${own ? 'ask_own' : 'ask'}`
          }
          values={{
            person: personName(mx, approval.requester),
            tool: approval.tool_name,
            repository: issue?.repository,
          }}
          components={{ strong: <strong /> }}
          tOptions={{ interpolation: { escapeValue: false } }}
        />
      </p>
      <p className={css.facts}>
        {[
          agentName,
          ...(hideRoom ? [] : [roomLabel(approval.room_id)]),
          ...(connected ? [] : [t('Pages.approvals.version', { version: approval.tool_version })]),
          ...(approval.risk === 'high' ? [t('Pages.approvals.high_risk')] : []),
          t('Pages.approvals.expires', { count: left }),
        ].join(' · ')}
      </p>
      {reads.length > 0 && (
        <p className={css.facts}>{t(hostsKey(), { hosts: reads.join(', ') })}</p>
      )}
      {issue && (
        <section className={css.draft} aria-label={t('Agents.outside.draft')}>
          <p className={css.draftTitle}>{issue.title}</p>
          <p className={css.draftBody}>{issue.body}</p>
          {issue.labels.length > 0 && (
            <ul className={css.labels} aria-label={t('Agents.outside.labels')}>
              {issue.labels.map((label) => (
                <li key={label} className={css.label}>
                  {label}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {parameters.length > 0 && (
        <dl className={css.parameters} aria-label={t('Pages.approvals.parameters')}>
          {parameters.map(([name, value]) => (
            <div
              key={name}
              className={classNames(css.parameter, value.includes('\n') && css.parameterLong)}
            >
              <dt className={css.parameterName}>{name}</dt>
              <dd className={css.parameterValue}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {own && <p className={css.quiet}>{t('Pages.approvals.own')}</p>}
      {problem && (
        <p role="alert" className={css.problem}>
          {problem}
        </p>
      )}
      <div className={css.actions}>
        {!own && action('approve')}
        {action('deny')}
      </div>
    </Tag>
  );
}

/** Who did what with the agents and their tools, newest first, a page at a time. */
function AuditTrail() {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const now = useMinuteNow();
  const [lines, setLines] = useState<AuditLine[]>();
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    async (before?: string) => {
      if (!agentManager) return;
      setLoading(true);
      setFailed(false);
      try {
        const page = await requestWorkspaceGateway<AuditLine[]>(
          mx,
          agentManager,
          `/audit?limit=${PAGE}${before ? `&before=${encodeURIComponent(before)}` : ''}`
        );
        setLines((shown) => (before ? [...(shown ?? []), ...page] : page));
        setMore(page.length === PAGE);
      } catch {
        setFailed(true);
      }
      setLoading(false);
    },
    [mx, agentManager]
  );

  const describe = (line: AuditLine): string => {
    const key = actionKey(line.action);
    const subject = auditSubject(line);
    return [key ? t(key) : line.action, subject].filter(Boolean).join(' · ');
  };

  return (
    <>
      {lines && lines.length === 0 && <p className={css.quiet}>{t('Pages.approvals.log_empty')}</p>}
      {lines && lines.length > 0 && (
        <ul className={css.audit} aria-labelledby="agent-log">
          {lines.map((line) => (
            <li key={line.id} className={css.auditRow}>
              <span className={css.auditText}>
                <strong>
                  {line.actor.startsWith('@')
                    ? personName(mx, line.actor)
                    : t('Pages.approvals.operator')}
                </strong>{' '}
                {describe(line)}
                {line.outcome !== 'ok' && (
                  <span
                    className={
                      ['denied', 'refused', 'failed', 'unknown'].includes(line.outcome)
                        ? css.failed
                        : undefined
                    }
                  >
                    {' · '}
                    {t(OUTCOMES[line.outcome])}
                  </span>
                )}
              </span>
              <time
                className={css.auditWhen}
                dateTime={line.created_at}
                title={new Date(line.created_at).toLocaleString(i18n.language)}
              >
                {formatAgentTime(Date.parse(line.created_at), now, i18n.language)}
              </time>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className={css.problem}>
          {t('Pages.approvals.log_failed')}
        </p>
      )}
      {more && (
        <div className={css.actions}>
          <Button
            size="300"
            radii="300"
            variant="Secondary"
            fill="Soft"
            aria-disabled={loading}
            before={loading ? <Spinner size="100" variant="Secondary" fill="Soft" /> : undefined}
            onClick={() => !loading && load(lines?.[lines.length - 1]?.id)}
          >
            <Text as="span" size="B300">
              {t(lines ? 'Pages.approvals.log_more' : 'Pages.approvals.log_show')}
            </Text>
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * For the server's administrators, at the top of the Agents screens: the tool calls that wait
 * for a decision, which lapse in minutes. Nothing when none waits.
 */
export function ToolApprovals({ phone, agents }: SectionProps) {
  const { t } = useTranslation();
  const approvals = usePendingApprovals();
  if (!approvals || approvals.length === 0) return null;
  const nameOf = (id: string) => agents.find((agent) => agent.id === id)?.name ?? id;

  return (
    <section
      className={classNames(css.section, phone && css.sectionPhone)}
      aria-labelledby="tool-approvals"
    >
      <h2 id="tool-approvals" className={css.heading}>
        {t('Pages.approvals.title')}
      </h2>
      <ul className={css.list}>
        {approvals.map((approval) => (
          <RequestCard
            key={approval.id}
            approval={approval}
            agentName={nameOf(approval.agent_id)}
            phone={phone}
          />
        ))}
      </ul>
    </section>
  );
}

/** For the server's administrators, at the end of the Agents screens. */
export function AgentLog({ phone }: Pick<SectionProps, 'phone'>) {
  const { t } = useTranslation();
  if (!usePendingApprovals()) return null;
  return (
    <section
      className={classNames(css.section, phone && css.sectionPhone)}
      aria-labelledby="agent-log"
    >
      <h2 id="agent-log" className={css.heading}>
        {t('Pages.approvals.log')}
      </h2>
      <AuditTrail />
    </section>
  );
}

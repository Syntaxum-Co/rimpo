import type { MatrixClient } from 'matrix-js-sdk';
import { directName } from '../../../utils/matrix';

/** A tool call that waits for an administrator, as the Gateway describes it (`Approval`). */
export type ToolApproval = {
  id: string;
  agent_id: string;
  room_id: string;
  requester: string;
  /** `connection:` and an ID for a connected service, which has settings but no versions. */
  tool_id?: string;
  tool_name: string;
  tool_version: number;
  risk: 'low' | 'high';
  /** Hosts the tool reads from, as `https://api.example.org`; absent on an older Gateway. */
  permissions?: string[];
  parameters: Record<string, unknown>;
  expires_at: string;
};

/** A line of the Gateway's append-only audit log (`AuditEntry`). */
export type AuditLine = {
  id: string;
  created_at: string;
  actor: string;
  action: string;
  outcome: 'ok' | 'approved' | 'denied' | 'refused' | 'started' | 'failed' | 'unknown';
  target: string;
  details: Record<string, unknown>;
};

const ACTIONS: Record<string, string> = {
  'agent.save': 'Pages.approvals.action.agent_save',
  'agent.delete': 'Pages.approvals.action.agent_delete',
  'encryption.reset': 'Pages.approvals.action.encryption_reset',
  'encryption.cross_sign': 'Pages.approvals.action.encryption_cross_sign',
  'encryption.accept_identity': 'Pages.approvals.action.encryption_accept_identity',
  'memory.clear': 'Pages.approvals.action.memory_clear',
  'tool.publish': 'Pages.approvals.action.tool_publish',
  'tool.rollback': 'Pages.approvals.action.tool_rollback',
  'tool.run': 'Pages.approvals.action.tool_run',
  'connection.save': 'Agents.connections.save',
  'connection.delete': 'Agents.connections.delete',
  'connection.read': 'Agents.connections.read',
  'connection.write': 'Agents.outside.log_issue',
  'connection.use': 'Agents.outside.log_use',
  'approval.request': 'Pages.approvals.action.approval_request',
  'approval.decide': 'Pages.approvals.action.approval_decide',
};

/** The copy for what came of an action; a plain 'ok' goes without saying. */
export const OUTCOMES: Record<Exclude<AuditLine['outcome'], 'ok'>, string> = {
  approved: 'Pages.approvals.outcome.approved',
  denied: 'Pages.approvals.outcome.denied',
  refused: 'Pages.approvals.outcome.refused',
  started: 'Pages.approvals.outcome.started',
  failed: 'Pages.approvals.outcome.failed',
  unknown: 'Agents.outside.log_unknown',
};

/** The copy for an action; a newer Gateway's unknown actions are shown as they came. */
export const actionKey = (action: string): string | undefined => ACTIONS[action];

/** What the line is about: the tool's name where the target is only an opaque ID. */
export const auditSubject = ({ target, details }: AuditLine): string | undefined => {
  if (typeof details.tool_name === 'string') return details.tool_name;
  return /^[0-9a-f]{32}$/.test(target) ? undefined : target;
};

export const minutesLeft = (expiresAt: string, now: number): number =>
  Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000));

/** Text that would look like a number, a list or nothing at all without its quotes. */
const needsQuotes = (value: string): boolean => {
  if (!value.trim()) return true;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
};

/** One "name: value" per argument; text without quotes where it can't be mistaken for
 * anything else, the rest as JSON. */
export const parameterLines = (parameters: Record<string, unknown>): [string, string][] =>
  Object.entries(parameters).map(([name, value]) => [
    name,
    typeof value === 'string' && !needsQuotes(value) ? value : JSON.stringify(value, null, 2),
  ]);

export const isConnected = ({ tool_id: id }: Pick<ToolApproval, 'tool_id'>): boolean =>
  !!id?.startsWith('connection:');

export type IssueDraft = { repository: string; title: string; body: string; labels: string[] };

const ISSUE_FIELDS = ['connection', 'operation', 'repository', 'title', 'body', 'labels'];

/**
 * The issue a request would create. Undefined for any other call, and for one with something
 * more in it: the plain list of arguments then shows all there is.
 */
export const issueDraft = (
  approval: Pick<ToolApproval, 'tool_id' | 'parameters'>
): IssueDraft | undefined => {
  const { parameters } = approval;
  const { operation, repository, title, body, labels } = parameters;
  if (
    !isConnected(approval) ||
    operation !== 'create_issue' ||
    Object.keys(parameters).some((name) => !ISSUE_FIELDS.includes(name)) ||
    typeof repository !== 'string' ||
    typeof title !== 'string' ||
    typeof body !== 'string' ||
    !Array.isArray(labels) ||
    !labels.every((label) => typeof label === 'string')
  ) {
    return undefined;
  }
  return { repository, title, body, labels };
};

const SERVER_CALL_FIELDS = ['connection', 'server', 'tool', 'arguments'];

/**
 * What a call sends to an outside server's tool, whose name is already in the request's own.
 * Undefined for any other call, and for one with something more in it.
 */
export const serverArguments = (
  approval: Pick<ToolApproval, 'tool_id' | 'parameters'>
): Record<string, unknown> | undefined => {
  const { parameters } = approval;
  const sent = parameters.arguments;
  if (
    !isConnected(approval) ||
    SERVER_CALL_FIELDS.some((name) => !(name in parameters)) ||
    Object.keys(parameters).length !== SERVER_CALL_FIELDS.length ||
    !sent ||
    typeof sent !== 'object' ||
    Array.isArray(sent)
  ) {
    return undefined;
  }
  return sent as Record<string, unknown>;
};

/** The person's name as this client knows it, else the local part of their address. */
export const personName = (mx: MatrixClient, userId: string): string =>
  directName(mx.getUser(userId)?.displayName || userId);

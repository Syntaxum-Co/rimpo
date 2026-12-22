/*
 * A tool call that needs an administrator (version 1): `com.rimpo.agent.approval`, a key in the
 * agent's `m.notice` content. The Gateway edits the message once it is answered, so the client
 * reads it from the latest edit's `m.new_content`. It names the tool and who asked, never the
 * arguments: those reach administrators through the Gateway, which also decides who they are.
 */

export const AGENT_APPROVAL_KEY = 'com.rimpo.agent.approval';

export type ApprovalNotice = {
  id: string;
  status: 'pending' | 'approved' | 'denied';
  requester: string;
  tool: string;
  expiresAt: number;
  /** The Gateway carries it out once approved; nobody has to ask again. */
  automatic: boolean;
};

const STATUSES: ApprovalNotice['status'][] = ['pending', 'approved', 'denied'];

/** The request a message carries, or undefined when it has no valid version 1 block. */
export const readApprovalNotice = (
  content: Record<string, unknown> | undefined
): ApprovalNotice | undefined => {
  const block = content?.[AGENT_APPROVAL_KEY] as Record<string, unknown> | undefined;
  if (!block || typeof block !== 'object' || block.version !== 1) return undefined;
  const { id, requester, tool } = block;
  const status = STATUSES.find((item) => item === block.status);
  const expiresAt = typeof block.expires_at === 'string' ? Date.parse(block.expires_at) : NaN;
  if (
    !status ||
    Number.isNaN(expiresAt) ||
    typeof id !== 'string' ||
    !/^[0-9a-f]{32}$/.test(id) ||
    typeof requester !== 'string' ||
    !/^@[^\s:]+:\S+$/.test(requester) ||
    typeof tool !== 'string' ||
    // A tool's name, or a connection's own name and what is asked of it.
    !/^[^\p{C}\p{Zl}\p{Zp}]{1,240}$/u.test(tool) ||
    !tool.trim()
  ) {
    return undefined;
  }
  return { id, status, requester, tool, expiresAt, automatic: block.automatic === true };
};

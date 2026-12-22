/*
 * What became of an approved issue (version 1): `com.rimpo.agent.issue`, a key in the agent's
 * `m.notice` content. The address is built here from checked parts, never taken from the event.
 */

export const AGENT_ISSUE_KEY = 'com.rimpo.agent.issue';

export type IssueResult = { repository: string; url: string } & (
  | { status: 'created'; number: number }
  | { status: 'failed'; reason?: string }
  | { status: 'unknown' }
);

/** The outcome a message carries, or undefined when it has no valid version 1 block. */
export const readIssueResult = (
  content: Record<string, unknown> | undefined
): IssueResult | undefined => {
  const block = content?.[AGENT_ISSUE_KEY] as Record<string, unknown> | undefined;
  if (!block || typeof block !== 'object' || block.version !== 1) return undefined;
  const { repository, status, number, reason } = block;
  if (
    typeof repository !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}\/[A-Za-z0-9._-]{1,100}$/.test(repository) ||
    /\/\.{1,2}$/.test(repository)
  ) {
    return undefined;
  }
  const url = `https://github.com/${repository}/issues`;
  if (status === 'created') {
    if (!Number.isSafeInteger(number) || (number as number) < 1) return undefined;
    return { status, repository, number: number as number, url: `${url}/${number}` };
  }
  if (status === 'failed') {
    const text = typeof reason === 'string' ? reason.slice(0, 300) : undefined;
    return { status, repository, url, reason: text };
  }
  return status === 'unknown' ? { status, repository, url } : undefined;
};

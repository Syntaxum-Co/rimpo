import { describe, expect, it } from 'vitest';
import { AGENT_APPROVAL_KEY, readApprovalNotice } from './approvalNotice';

const block = {
  version: 1,
  id: 'a'.repeat(32),
  status: 'pending',
  requester: '@bob:example.org',
  tool: 'weather',
  expires_at: '2026-12-22T14:30:00+00:00',
};
const read = (changes: Record<string, unknown>) =>
  readApprovalNotice({ [AGENT_APPROVAL_KEY]: { ...block, ...changes } });

describe('readApprovalNotice', () => {
  it('reads a version 1 block', () => {
    expect(read({})).toEqual({
      id: block.id,
      status: 'pending',
      requester: '@bob:example.org',
      tool: 'weather',
      expiresAt: Date.UTC(2026, 11, 22, 14, 30),
      automatic: false,
    });
  });

  it('reads a request to a connected service', () => {
    expect(read({ tool: 'Código do produto: create issue', automatic: true })).toMatchObject({
      tool: 'Código do produto: create issue',
      automatic: true,
    });
  });

  it.each([
    { version: 2 },
    { id: '../agents' },
    { status: 'consumed' },
    { requester: 'bob' },
    { tool: 'weather\u202e' },
    { tool: 'weather\nApproved' },
    { tool: 'x'.repeat(241) },
    { expires_at: 'soon' },
  ])('refuses %j', (changes) => {
    expect(read(changes)).toBeUndefined();
  });

  it('gives nothing for other messages', () => {
    expect(readApprovalNotice({ body: 'hi' })).toBeUndefined();
    expect(readApprovalNotice(undefined)).toBeUndefined();
  });
});

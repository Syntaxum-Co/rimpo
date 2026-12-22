import { describe, expect, it } from 'vitest';
import { actionKey, auditSubject, AuditLine, minutesLeft, parameterLines } from './approvalData';

const line = (fields: Partial<AuditLine>): AuditLine => ({
  id: '1',
  created_at: '2026-01-01T00:00:00Z',
  actor: '@a:x',
  action: 'tool.run',
  outcome: 'ok',
  target: 'helper',
  details: {},
  ...fields,
});

describe('approval data', () => {
  it('has copy for known actions only', () => {
    expect(actionKey('approval.decide')).toBe('Pages.approvals.action.approval_decide');
    expect(actionKey('something.new')).toBeUndefined();
  });

  it('names the tool and hides opaque IDs', () => {
    expect(auditSubject(line({}))).toBe('helper');
    expect(auditSubject(line({ details: { tool_name: 'double' } }))).toBe('double');
    expect(auditSubject(line({ target: 'a'.repeat(32) }))).toBeUndefined();
  });

  it('rounds the time left up and never below zero', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(minutesLeft('2026-01-01T00:01:01Z', now)).toBe(2);
    expect(minutesLeft('2025-12-31T23:59:00Z', now)).toBe(0);
  });

  it('shows every argument, whatever its type', () => {
    expect(parameterLines({ text: 'hi', count: 2, on: false, none: null })).toEqual([
      ['text', 'hi'],
      ['count', '2'],
      ['on', 'false'],
      ['none', 'null'],
    ]);
  });
});

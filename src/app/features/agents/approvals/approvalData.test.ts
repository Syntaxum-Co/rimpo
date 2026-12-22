import { describe, expect, it } from 'vitest';
import {
  actionKey,
  auditSubject,
  AuditLine,
  issueDraft,
  minutesLeft,
  parameterLines,
  serverArguments,
} from './approvalData';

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

  it('tells text apart from what it looks like', () => {
    expect(parameterLines({ a: '2', b: 'null', c: ' ', d: '"hi"', e: '2 items' })).toEqual([
      ['a', '"2"'],
      ['b', '"null"'],
      ['c', '" "'],
      ['d', '"\\"hi\\""'],
      ['e', '2 items'],
    ]);
  });

  it('reads an issue only when it can show everything in it', () => {
    const issue = { repository: 'acme/api', title: 'T', body: 'B', labels: ['bug'] };
    const parameters = { connection: 'product', operation: 'create_issue', ...issue };
    const read = (changes: object, id = 'connection:product') =>
      issueDraft({ tool_id: id, parameters: { ...parameters, ...changes } });
    expect(read({})).toEqual(issue);
    expect(read({ assignees: ['mona'] })).toBeUndefined();
    expect(read({ operation: 'issue' })).toBeUndefined();
    expect(read({ labels: [1] })).toBeUndefined();
    expect(read({}, 'a'.repeat(64))).toBeUndefined();
  });

  it('shows what goes to a server, and all there is when anything is unusual', () => {
    const parameters = { connection: 'l', server: 'l', tool: 'find', arguments: { query: 'x' } };
    const read = (changes: object, id = 'connection:l') =>
      serverArguments({ tool_id: id, parameters: { ...parameters, ...changes } });
    expect(read({})).toEqual({ query: 'x' });
    expect(read({ arguments: {} })).toEqual({});
    expect(read({ also: 1 })).toBeUndefined();
    expect(read({ arguments: ['x'] })).toBeUndefined();
    expect(read({}, 'a'.repeat(64))).toBeUndefined();
  });
});

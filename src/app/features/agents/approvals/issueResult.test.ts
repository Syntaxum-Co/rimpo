import { describe, expect, it } from 'vitest';
import { AGENT_ISSUE_KEY, readIssueResult } from './issueResult';

const block = { version: 1, status: 'created', repository: 'acme/api', number: 41 };
const read = (changes: Record<string, unknown>) =>
  readIssueResult({ [AGENT_ISSUE_KEY]: { ...block, ...changes } });

describe('readIssueResult', () => {
  it('builds the address of a created issue', () => {
    expect(read({ url: 'https://evil.example' })).toEqual({
      status: 'created',
      repository: 'acme/api',
      number: 41,
      url: 'https://github.com/acme/api/issues/41',
    });
  });

  it('reads the other outcomes', () => {
    expect(read({ status: 'unknown' })?.url).toBe('https://github.com/acme/api/issues');
    expect(read({ status: 'failed', reason: 'no' })).toMatchObject({ reason: 'no' });
    expect(read({ status: 'failed', reason: 5 })).toMatchObject({ reason: undefined });
  });

  it.each([
    { version: 2 },
    { status: 'done' },
    { number: '41' },
    { number: 0 },
    { repository: 'acme/..' },
    { repository: 'acme/api/../../evil' },
    { repository: 'acme/api?x' },
  ])('refuses %j', (changes) => {
    expect(read(changes)).toBeUndefined();
  });

  it('gives nothing for other messages', () => {
    expect(readIssueResult({ body: 'hi' })).toBeUndefined();
    expect(readIssueResult(undefined)).toBeUndefined();
  });
});

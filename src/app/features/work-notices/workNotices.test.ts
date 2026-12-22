import { describe, expect, it } from 'vitest';
import { readWorkNotice, WEBHOOK_DATA_KEY } from './workNotices';

/*
 * Shapes of matrix-hookshot 7.7.0: the bridge's own keys are built as src/FormatUtil.ts,
 * src/format_util.rs and src/Connections/GithubRepo.ts do. Webhook bodies are cut down from the
 * examples in octokit/webhooks and in GitLab's documentation of webhook events.
 */

const HOOKSHOT = 'uk.half-shot.matrix-hookshot.github';
const REPO = { id: 186853002, name: 'acme/site', url: 'https://github.com/acme/site' };
const PULL_URL = 'https://github.com/acme/site/pull/2';
const PULL = { id: 279147437, number: 2, title: 'Update the README', url: PULL_URL };

const bridged = (extra: Record<string, unknown>) => ({
  msgtype: 'm.notice',
  body: '✳️ **octocat** merged PR [acme/site#2](…): "Update the README"',
  external_url: PULL_URL,
  [`${HOOKSHOT}.repo`]: REPO,
  ...extra,
});

const hooked = (data: unknown) => ({
  msgtype: 'm.notice',
  body: 'Received webhook data: …',
  [WEBHOOK_DATA_KEY]: data,
});

const repository = {
  id: 186853002,
  full_name: 'acme/site',
  html_url: 'https://github.com/acme/site',
};
const sender = { login: 'octocat', id: 21031067 };
const pullRequest = (change: Record<string, unknown> = {}) => ({
  action: 'opened',
  number: 2,
  pull_request: {
    html_url: PULL_URL,
    number: 2,
    state: 'open',
    title: 'Update the README',
    user: { login: 'hubot' },
    labels: [{ id: 1, name: 'docs', color: 'ededed' }],
    head: { ref: 'readme', sha: 'ec26c3e' },
    draft: false,
    merged: false,
    additions: 12,
    deletions: 3,
    ...change,
  },
  repository,
  sender,
});

describe('notices of the GitHub connection', () => {
  it('reads a new pull request and leaves the text, which says what happened', () => {
    const notice = readWorkNotice(
      bridged({ [`${HOOKSHOT}.issue`]: PULL, [`${HOOKSHOT}.pull_request`]: PULL })
    );
    expect(notice).toEqual({
      kind: 'pull_request',
      source: 'acme/site',
      number: '#2',
      title: 'Update the README',
      url: PULL_URL,
      labels: [],
      complete: false,
    });
  });

  it('tells a pull request from an issue when only the issue key is there', () => {
    expect(readWorkNotice(bridged({ [`${HOOKSHOT}.issue`]: PULL }))?.kind).toBe('pull_request');
    const url = 'https://github.com/acme/site/issues/2';
    expect(readWorkNotice(bridged({ [`${HOOKSHOT}.issue`]: { ...PULL, url } }))?.kind).toBe(
      'issue'
    );
  });

  it('reads a push without the address of who pushed', () => {
    const notice = readWorkNotice(
      bridged({
        external_url: 'https://github.com/acme/site/compare/a...b',
        [`${HOOKSHOT}.push`]: {
          commits: ['a1', 'b2'],
          pusher: 'octocat <octocat@example.org>',
          ref: 'refs/heads/fix/login',
          base_ref: null,
        },
      })
    );
    expect(notice).toMatchObject({
      kind: 'push',
      actor: 'octocat',
      branch: 'fix/login',
      commits: 2,
      complete: true,
    });
    expect(JSON.stringify(notice)).not.toContain('@example.org');
  });

  it('leaves alone what has no keys: workflow runs, releases, GitLab and Figma', () => {
    expect(readWorkNotice({ msgtype: 'm.notice', body: '✅ Workflow **CI** passed' })).toBe(
      undefined
    );
    expect(
      readWorkNotice({
        msgtype: 'm.notice',
        body: '**A** [commented](https://www.figma.com/file/K#1) on [Home](…): Hi',
        'uk.half-shot.matrix-hookshot.figma.comment_id': '1',
      })
    ).toBe(undefined);
  });
});

describe('GitHub webhooks', () => {
  it('reads a pull request in full', () => {
    expect(readWorkNotice(hooked(pullRequest()))).toEqual({
      kind: 'pull_request',
      source: 'acme/site',
      number: '#2',
      title: 'Update the README',
      state: 'open',
      actor: 'octocat',
      labels: ['docs'],
      branch: 'readme',
      lines: { added: 12, removed: 3 },
      url: PULL_URL,
      complete: true,
    });
  });

  it.each([
    [{ draft: true }, 'draft'],
    [{ state: 'closed' }, 'closed'],
    [{ state: 'closed', merged: true }, 'merged'],
  ])('reads the state from %j', (change, state) => {
    expect(readWorkNotice(hooked(pullRequest(change)))?.state).toBe(state);
  });

  it('leaves reviews, comments and other actions as text', () => {
    expect(readWorkNotice(hooked({ ...pullRequest(), review: { state: 'approved' } }))).toBe(
      undefined
    );
    expect(readWorkNotice(hooked({ ...pullRequest(), comment: { body: 'hi' } }))).toBe(undefined);
    expect(readWorkNotice(hooked({ ...pullRequest(), action: 'assigned' }))).toBe(undefined);
  });

  const run = (status: string, conclusion: string | null) =>
    hooked({
      action: status,
      repository,
      sender,
      workflow: { name: 'CI' },
      workflow_run: {
        name: '',
        display_title: 'Update the README',
        run_number: 163,
        head_branch: 'main',
        html_url: 'https://github.com/acme/site/actions/runs/289782451',
        status,
        conclusion,
      },
    });

  it.each([
    ['completed', 'success', 'passed'],
    ['completed', 'failure', 'failed'],
    ['completed', 'timed_out', 'failed'],
    ['completed', 'cancelled', 'canceled'],
    ['in_progress', null, 'running'],
  ])('reads a build that is %s with %s', (status, conclusion, state) => {
    expect(readWorkNotice(run(status, conclusion))).toMatchObject({
      kind: 'build',
      number: '#163',
      title: 'CI · Update the README',
      branch: 'main',
      state,
    });
  });

  it('leaves a result it has no word for as text', () => {
    expect(readWorkNotice(run('completed', 'neutral'))).toBe(undefined);
    expect(readWorkNotice(run('completed', 'constructor'))).toBe(undefined);
  });

  it('reads issues, releases and pushes', () => {
    const url = 'https://github.com/acme/site/issues/1';
    const issue = { html_url: url, number: 1, title: 'Typo', state: 'closed', labels: [] };
    expect(readWorkNotice(hooked({ action: 'closed', issue, repository, sender }))).toMatchObject({
      kind: 'issue',
      state: 'closed',
    });
    const release = { html_url: 'https://github.com/acme/site/r', tag_name: '1.0', name: null };
    expect(
      readWorkNotice(hooked({ action: 'published', release, repository, sender }))
    ).toMatchObject({ kind: 'release', title: '1.0', state: 'published' });
    const push = {
      ref: 'refs/tags/v1',
      commits: [],
      compare: 'https://github.com/acme/site/compare/v1',
      repository,
      sender,
    };
    expect(readWorkNotice(hooked(push))).toMatchObject({ kind: 'push', branch: 'v1', commits: 0 });
    expect(readWorkNotice(hooked({ ...push, deleted: true }))).toBe(undefined);
  });
});

describe('GitLab webhooks', () => {
  const project = {
    path_with_namespace: 'flightjs/flight-management',
    web_url: 'https://gitlab.example.com/flightjs/flight-management',
  };
  const user = { name: 'Alex Garcia', username: 'agarcia', email: 'agarcia@example.com' };
  const merge = (change: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) =>
    hooked({
      object_kind: 'merge_request',
      user,
      project,
      labels: [{ id: 19, title: 'enhancement' }],
      object_attributes: {
        iid: 16,
        title: 'Add input validation',
        state: 'opened',
        draft: false,
        source_branch: 'feature/validation',
        url: `${project.web_url}/-/merge_requests/16`,
        added_lines: null,
        deleted_lines: null,
        action: 'open',
        ...change,
      },
      ...rest,
    });

  it('reads a merge request', () => {
    expect(readWorkNotice(merge())).toEqual({
      kind: 'merge_request',
      source: 'flightjs/flight-management',
      number: '!16',
      title: 'Add input validation',
      state: 'open',
      actor: 'Alex Garcia',
      labels: ['enhancement'],
      branch: 'feature/validation',
      lines: undefined,
      url: `${project.web_url}/-/merge_requests/16`,
      complete: true,
    });
    expect(readWorkNotice(merge({ action: 'merge', state: 'merged' }))?.state).toBe('merged');
  });

  it('reads an update only when it changes the draft state', () => {
    const draft = { action: 'update', draft: true };
    expect(readWorkNotice(merge(draft))).toBe(undefined);
    const changes = { draft: { previous: false, current: true } };
    expect(readWorkNotice(merge(draft, { changes }))?.state).toBe('draft');
    expect(readWorkNotice(merge({ action: 'approved' }))).toBe(undefined);
  });

  it('reads pipelines, releases and pushes', () => {
    const pipeline = (status: string) =>
      hooked({
        object_kind: 'pipeline',
        user,
        project,
        commit: { title: 'Validate email' },
        object_attributes: {
          id: 31,
          ref: 'main',
          status,
          url: `${project.web_url}/-/pipelines/31`,
        },
      });
    expect(readWorkNotice(pipeline('failed'))).toMatchObject({
      kind: 'build',
      number: '#31',
      title: 'Validate email',
      state: 'failed',
    });
    expect(readWorkNotice(pipeline('skipped'))).toBe(undefined);

    const release = { object_kind: 'release', action: 'create', name: 'v1.1', project };
    expect(
      readWorkNotice(hooked({ ...release, url: `${project.web_url}/-/releases/v1.1` }))
    ).toMatchObject({ kind: 'release', title: 'v1.1' });

    const push = {
      object_kind: 'push',
      ref: 'refs/heads/fix/a b',
      after: 'da15608',
      user_name: 'John Smith',
      total_commits_count: 4,
      project,
    };
    expect(readWorkNotice(hooked(push))).toMatchObject({
      kind: 'push',
      actor: 'John Smith',
      commits: 4,
      url: `${project.web_url}/-/commits/fix/a%20b`,
    });
    expect(readWorkNotice(hooked({ ...push, after: '0'.repeat(40) }))).toBe(undefined);
  });
});

describe('Figma webhooks', () => {
  const comment = {
    event_type: 'FILE_COMMENT',
    file_key: 'zH95nZC1WTqD9XSHfj8pHy',
    file_name: 'Checkout',
    comment_id: '32',
    comment: [{ text: 'Is this ' }, { mention: '811724164054158337' }, { text: 'final?' }],
    triggered_by: { id: '811724164054158337', handle: 'Evan Wallace' },
    passcode: 'secret-passcode',
  };

  it('reads a comment, never its passcode', () => {
    const notice = readWorkNotice(hooked(comment));
    expect(notice).toMatchObject({
      kind: 'comment',
      source: 'Checkout',
      title: 'Is this final?',
      actor: 'Evan Wallace',
      url: 'https://www.figma.com/file/zH95nZC1WTqD9XSHfj8pHy#32',
    });
    expect(JSON.stringify(notice)).not.toContain('secret-passcode');
  });

  it('refuses a file key that would lead somewhere else', () => {
    expect(readWorkNotice(hooked({ ...comment, file_key: '../login' }))).toBe(undefined);
  });
});

describe('content that is not to be trusted', () => {
  it.each([
    undefined,
    {},
    hooked(null),
    hooked('text'),
    hooked([]),
    hooked({ repository: [] }),
    hooked({ object_kind: 'merge_request' }),
    hooked({ ...pullRequest(), repository: { full_name: 7 } }),
    hooked(pullRequest({ title: '   ' })),
    hooked(pullRequest({ number: '2' })),
    hooked(pullRequest({ number: -2 })),
    bridged({ [`${HOOKSHOT}.issue`]: 'x' }),
    bridged({ [`${HOOKSHOT}.push`]: { ref: 1 }, external_url: undefined }),
  ])('draws nothing for %j', (content) => {
    expect(readWorkNotice(content)).toBe(undefined);
  });

  it.each([
    // eslint-disable-next-line no-script-url
    'javascript:alert(1)',
    'data:text/html,x',
    'https://github.com@evil.example/',
    '//evil.example',
    `https://github.com/${'a'.repeat(2100)}`,
    null,
  ])('refuses the link %s', (url) => {
    expect(readWorkNotice(hooked(pullRequest({ html_url: url })))).toBe(undefined);
  });

  it('cuts long text and takes out marks that turn the text around', () => {
    const labels = Array.from({ length: 90 }, () => ({ name: 'x'.repeat(100) }));
    const notice = readWorkNotice(
      hooked(pullRequest({ title: `a\u202Eb\n\u0000${'😀'.repeat(400)}`, labels }))
    );
    expect(Array.from(notice?.title ?? '')).toHaveLength(200);
    expect(notice?.title?.startsWith('a b 😀')).toBe(true);
    expect(notice?.labels).toHaveLength(20);
    expect(notice?.labels[0]).toHaveLength(40);
  });
});

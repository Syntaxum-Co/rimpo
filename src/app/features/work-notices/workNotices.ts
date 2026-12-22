/*
 * Notices from work tools that the Hookshot bridge posts, read from the structured keys of its
 * events (matrix-hookshot 7.7.0), never from their text:
 *
 * - `uk.half-shot.matrix-hookshot.github.{repo,issue,pull_request,push}`, from its GitHub
 *   connection (`src/FormatUtil.ts`, `src/format_util.rs`, `src/Connections/GithubRepo.ts`).
 *   Except for a push they don't say what happened, so the message's text stays above the card.
 * - `uk.half-shot.hookshot.webhook_data`, the body of a webhook that a GitHub repository, a
 *   GitLab project or a Figma team sent to one of its generic webhooks
 *   (`src/Connections/GenericHook.ts`). It has everything, so the card replaces the text.
 *
 * Its GitLab and Figma connections, and its GitHub notices about workflow runs and releases,
 * carry no such keys: those messages stay as they are. docs/integrations-hookshot.md has the
 * whole list. Call this only for an account the room trusts (`workSources.ts`).
 */

const GITHUB_KEY = 'uk.half-shot.matrix-hookshot.github';
export const WEBHOOK_DATA_KEY = 'uk.half-shot.hookshot.webhook_data';

export type WorkKind =
  | 'pull_request'
  | 'merge_request'
  | 'issue'
  | 'build'
  | 'release'
  | 'push'
  | 'comment';

export type WorkState =
  | 'open'
  | 'draft'
  | 'merged'
  | 'closed'
  | 'published'
  | 'running'
  | 'passed'
  | 'failed'
  | 'canceled';

export type WorkNotice = {
  kind: WorkKind;
  /** The repository, project or design file. */
  source: string;
  /** With its sign, as the service writes it: `#12`, `!5`. */
  number?: string;
  title?: string;
  state?: WorkState;
  /** Who did it. */
  actor?: string;
  labels: string[];
  branch?: string;
  commits?: number;
  lines?: { added: number; removed: number };
  url: string;
  /** The card says all that the message says, so it takes the place of the text. */
  complete: boolean;
};

type Data = Record<string, unknown>;

const MAX_SOURCE = 140;
const MAX_TITLE = 200;
const MAX_NAME = 80;
const MAX_LABEL = 40;
const MAX_LABELS = 20;
const MAX_URL = 2048;

const object = (value: unknown): Data | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Data)
    : undefined;

// Control characters, and the marks that reverse the direction of the text around them.
const UNSAFE = /[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]+/gu;

const text = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const clean = value
    .slice(0, max * 4)
    .replace(UNSAFE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return undefined;
  const letters = Array.from(clean);
  return letters.length > max ? `${letters.slice(0, max - 1).join('')}…` : clean;
};

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

const link = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.length > MAX_URL) return undefined;
  try {
    const url = new URL(value);
    const web = url.protocol === 'https:' || url.protocol === 'http:';
    return web && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
};

const numbered = (sign: '#' | '!', value: unknown): string | undefined => {
  const number = count(value);
  return number ? `${sign}${number}` : undefined;
};

const labelsOf = (value: unknown, key: 'name' | 'title'): string[] =>
  Array.isArray(value)
    ? value.slice(0, MAX_LABELS).flatMap((label) => text(object(label)?.[key], MAX_LABEL) ?? [])
    : [];

/** `refs/heads/main` → `main`; a tag keeps its name the same way. */
const refName = (value: unknown): string | undefined =>
  typeof value === 'string'
    ? text(value.replace(/^refs\/(heads|tags)\//, ''), MAX_NAME)
    : undefined;

const linesOf = (added: unknown, removed: unknown): WorkNotice['lines'] => {
  const plus = count(added);
  const minus = count(removed);
  return plus === undefined || minus === undefined ? undefined : { added: plus, removed: minus };
};

type Draft = Omit<WorkNotice, 'source' | 'url' | 'labels' | 'complete'> & {
  source: unknown;
  url: unknown;
  labels?: string[];
};

/** A notice needs a place and a link. Without them the message stays as it is. */
const finish = (draft: Draft, complete: boolean): WorkNotice | undefined => {
  const source = text(draft.source, MAX_SOURCE);
  const url = link(draft.url);
  return source && url
    ? { ...draft, source, url, labels: draft.labels ?? [], complete }
    : undefined;
};

/* Hookshot's own GitHub notices */

const readBridgeNotice = (content: Data): WorkNotice | undefined => {
  const source = object(content[`${GITHUB_KEY}.repo`])?.name;

  const push = object(content[`${GITHUB_KEY}.push`]);
  if (push) {
    const { pusher } = push;
    return finish(
      {
        kind: 'push',
        source,
        // "name <address>": the address is not for show.
        actor: typeof pusher === 'string' ? text(pusher.split('<')[0], MAX_NAME) : undefined,
        branch: refName(push.ref),
        commits: Array.isArray(push.commits) ? push.commits.length : undefined,
        url: content.external_url,
      },
      true
    );
  }

  const pull = object(content[`${GITHUB_KEY}.pull_request`]);
  const item = pull ?? object(content[`${GITHUB_KEY}.issue`]);
  const title = text(item?.title, MAX_TITLE);
  const number = numbered('#', item?.number);
  if (!item || !title || !number) return undefined;
  // Only the notice of a new pull request has its own key. The later ones use the issue's.
  const isPull = !!pull || (typeof item.url === 'string' && /\/pull\/\d+$/.test(item.url));
  return finish(
    { kind: isPull ? 'pull_request' : 'issue', source, number, title, url: item.url },
    false
  );
};

/* What GitHub sends: https://docs.github.com/webhooks/webhook-events-and-payloads */

const PULL_ACTIONS = ['opened', 'reopened', 'closed', 'ready_for_review', 'converted_to_draft'];
const ISSUE_ACTIONS = ['opened', 'reopened', 'closed'];
const RUN_RESULTS = new Map<unknown, WorkState>([
  ['success', 'passed'],
  ['failure', 'failed'],
  ['timed_out', 'failed'],
  ['startup_failure', 'failed'],
  ['cancelled', 'canceled'],
]);
const RUN_WAITING = ['queued', 'requested', 'waiting', 'pending', 'in_progress'];

const pullState = (pull: Data): WorkState | undefined => {
  if (pull.merged === true) return 'merged';
  if (pull.state === 'closed') return 'closed';
  if (pull.state !== 'open') return undefined;
  return pull.draft === true ? 'draft' : 'open';
};

const issueState = (state: unknown): WorkState | undefined => {
  if (state === 'open' || state === 'opened') return 'open';
  return state === 'closed' ? 'closed' : undefined;
};

const runState = (run: Data): WorkState | undefined => {
  if (run.status === 'completed') return RUN_RESULTS.get(run.conclusion);
  return RUN_WAITING.includes(run.status as string) ? 'running' : undefined;
};

const readGitHub = (data: Data, repository: Data): WorkNotice | undefined => {
  const source = repository.full_name;
  const actor = text(object(data.sender)?.login, MAX_NAME);
  // Comments and reviews name their pull request or issue too, and say something else.
  if (data.comment || data.review) return undefined;

  const pull = object(data.pull_request);
  if (pull) {
    const state = pullState(pull);
    const title = text(pull.title, MAX_TITLE);
    const number = numbered('#', pull.number);
    if (!PULL_ACTIONS.includes(data.action as string) || !state || !title || !number) {
      return undefined;
    }
    return finish(
      {
        kind: 'pull_request',
        source,
        number,
        title,
        state,
        actor,
        labels: labelsOf(pull.labels, 'name'),
        branch: text(object(pull.head)?.ref, MAX_NAME),
        lines: linesOf(pull.additions, pull.deletions),
        url: pull.html_url,
      },
      true
    );
  }

  const issue = object(data.issue);
  if (issue) {
    const state = issueState(issue.state);
    const title = text(issue.title, MAX_TITLE);
    const number = numbered('#', issue.number);
    if (!ISSUE_ACTIONS.includes(data.action as string) || !state || !title || !number) {
      return undefined;
    }
    return finish(
      {
        kind: 'issue',
        source,
        number,
        title,
        state,
        actor,
        labels: labelsOf(issue.labels, 'name'),
        url: issue.html_url,
      },
      true
    );
  }

  const run = object(data.workflow_run);
  if (run) {
    const state = runState(run);
    const names = [text(run.name, MAX_NAME), text(run.display_title, MAX_TITLE)];
    if (!names[0]) names[0] = text(object(data.workflow)?.name, MAX_NAME);
    if (!state) return undefined;
    return finish(
      {
        kind: 'build',
        source,
        number: numbered('#', run.run_number),
        title: text(names.filter(Boolean).join(' · '), MAX_TITLE),
        state,
        actor,
        branch: text(run.head_branch, MAX_NAME),
        url: run.html_url,
      },
      true
    );
  }

  const release = object(data.release);
  if (release) {
    const draft = release.draft === true;
    if (data.action !== 'published' && !(data.action === 'created' && draft)) return undefined;
    return finish(
      {
        kind: 'release',
        source,
        title: text(release.name, MAX_TITLE) ?? text(release.tag_name, MAX_TITLE),
        state: draft ? 'draft' : 'published',
        actor,
        url: release.html_url,
      },
      true
    );
  }

  if (typeof data.ref === 'string' && Array.isArray(data.commits) && data.deleted !== true) {
    return finish(
      {
        kind: 'push',
        source,
        actor,
        branch: refName(data.ref),
        commits: data.commits.length,
        url: data.compare,
      },
      true
    );
  }
  return undefined;
};

/* What GitLab sends: https://docs.gitlab.com/user/project/integrations/webhook_events/ */

const MERGE_ACTIONS = ['open', 'reopen', 'close', 'merge'];
const PIPELINE_STATES = new Map<unknown, WorkState>([
  ['success', 'passed'],
  ['failed', 'failed'],
  ['canceled', 'canceled'],
  ['running', 'running'],
  ['pending', 'running'],
]);

const mergeState = (item: Data): WorkState | undefined => {
  if (item.state === 'merged') return 'merged';
  const state = issueState(item.state);
  return state === 'open' && item.draft === true ? 'draft' : state;
};

const readGitLab = (data: Data, project: Data): WorkNotice | undefined => {
  const source = project.path_with_namespace;
  const user = object(data.user);
  const actor = text(user?.name, MAX_NAME) ?? text(data.user_name, MAX_NAME);
  const item = object(data.object_attributes);
  const kind = data.object_kind;

  if (item && (kind === 'merge_request' || kind === 'issue')) {
    const merge = kind === 'merge_request';
    const draftChanged = item.action === 'update' && !!object(object(data.changes)?.draft);
    const known = MERGE_ACTIONS.includes(item.action as string) || (merge && draftChanged);
    const state = merge ? mergeState(item) : issueState(item.state);
    const title = text(item.title, MAX_TITLE);
    const number = numbered(merge ? '!' : '#', item.iid);
    if (!known || !state || !title || !number) return undefined;
    return finish(
      {
        kind,
        source,
        number,
        title,
        state,
        actor,
        labels: labelsOf(data.labels, 'title'),
        ...(merge && {
          branch: text(item.source_branch, MAX_NAME),
          lines: linesOf(item.added_lines, item.deleted_lines),
        }),
        url: item.url,
      },
      true
    );
  }

  if (item && kind === 'pipeline') {
    const state = PIPELINE_STATES.get(item.status);
    if (!state) return undefined;
    return finish(
      {
        kind: 'build',
        source,
        number: numbered('#', item.id),
        title: text(object(data.commit)?.title, MAX_TITLE) ?? text(item.name, MAX_TITLE),
        state,
        actor,
        branch: text(item.ref, MAX_NAME),
        url: item.url,
      },
      true
    );
  }

  if (kind === 'release' && data.action === 'create') {
    return finish(
      {
        kind: 'release',
        source,
        title: text(data.name, MAX_TITLE) ?? text(data.tag, MAX_TITLE),
        state: 'published',
        url: data.url,
      },
      true
    );
  }

  const branch = refName(data.ref);
  // A deleted branch has no commit after the push.
  const deleted = typeof data.after === 'string' && /^0+$/.test(data.after);
  if (kind === 'push' && branch && !deleted && typeof project.web_url === 'string') {
    return finish(
      {
        kind: 'push',
        source,
        actor,
        branch,
        commits: count(data.total_commits_count),
        // The payload has no page for the push. Hookshot links the branch's commits the same way.
        url: `${project.web_url}/-/commits/${String(data.ref)
          .replace(/^refs\/heads\//, '')
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`,
      },
      true
    );
  }
  return undefined;
};

/* What Figma sends for FILE_COMMENT; the fields are the ones of Hookshot's src/figma/Types.ts */

const readFigma = (data: Data): WorkNotice | undefined => {
  const { file_key: key, comment_id: id } = data;
  if (typeof key !== 'string' || !/^[A-Za-z0-9]{1,128}$/.test(key)) return undefined;
  if (typeof id !== 'string' || !/^\d{1,32}$/.test(id) || !Array.isArray(data.comment)) {
    return undefined;
  }
  // A mention comes as an entry without text.
  const parts = data.comment.slice(0, 50).flatMap((part) => {
    const words = object(part)?.text;
    return typeof words === 'string' ? words : [];
  });
  return finish(
    {
      kind: 'comment',
      source: data.file_name,
      title: text(parts.join(' '), MAX_TITLE),
      actor: text(object(data.triggered_by)?.handle, MAX_NAME),
      url: `https://www.figma.com/file/${key}#${id}`,
    },
    true
  );
};

/** The work notice in a message's content, or undefined when it has none that rimpo knows. */
export const readWorkNotice = (content: Data | undefined): WorkNotice | undefined => {
  if (!content) return undefined;
  const data = object(content[WEBHOOK_DATA_KEY]);
  if (!data) return readBridgeNotice(content);
  if (data.event_type === 'FILE_COMMENT') return readFigma(data);
  const project = object(data.project);
  if (typeof data.object_kind === 'string') return project && readGitLab(data, project);
  const repository = object(data.repository);
  return repository && readGitHub(data, repository);
};

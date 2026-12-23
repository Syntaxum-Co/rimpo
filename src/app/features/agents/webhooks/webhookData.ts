import { GatewayRequestError } from '../agentManagerApi';

/** What an event sent to a webhook causes. */
export type WebhookDoes = 'post' | 'start' | 'post_and_start';

/** What an administrator decides about a webhook; none of it changes later. */
export type NewWebhook = {
  name: string;
  room_id: string;
  agent_id: string;
  does: WebhookDoes;
  instructions: string;
};

/** A webhook as the Gateway lists it, without its secret. */
export type Webhook = NewWebhook & {
  id: string;
  address: string;
  previous_secret_until: string | null;
  last_event_at: string | null;
  /** Why the last event didn't reach the room; a fixed code. */
  problem: string | null;
  secret_ready: boolean;
};

/** The answer to creating or rotating one: the only time its secret is known here. */
export type WebhookSecret = { address: string; secret: string; name: string };

export const WEBHOOK_LIMITS = { name: 60, instructions: 1000 } as const;

export const DOES: Record<WebhookDoes, { label: string; text: string }> = {
  post: { label: 'Webhooks.does.post', text: 'Webhooks.does.post_text' },
  start: { label: 'Webhooks.does.start', text: 'Webhooks.does.start_text' },
  post_and_start: {
    label: 'Webhooks.does.post_and_start',
    text: 'Webhooks.does.post_and_start_text',
  },
};
export const DOES_ORDER: WebhookDoes[] = ['post', 'start', 'post_and_start'];

const PROBLEMS = new Map([
  ['agent_off', 'Webhooks.problem.agent_off'],
  ['agent_account', 'Webhooks.problem.agent_account'],
  ['room_not_joined', 'Webhooks.problem.room_not_joined'],
  ['room_encrypted', 'Webhooks.problem.room_encrypted'],
  ['room_not_allowed', 'Webhooks.problem.room_not_allowed'],
  ['provider_unavailable', 'Webhooks.problem.provider_unavailable'],
  ['send_refused', 'Webhooks.problem.send_refused'],
]);

/** What keeps a webhook from working, as a translation key. */
export const webhookProblem = (webhook: Webhook): string | undefined => {
  if (!webhook.secret_ready) return 'Webhooks.problem.secret_unreadable';
  if (!webhook.problem) return undefined;
  // A newer Gateway may name a reason that this client doesn't know.
  return PROBLEMS.get(webhook.problem) ?? 'Webhooks.last_refused';
};

/** What went wrong with a request about a webhook, as a translation key. */
export const webhookFailure = (error: unknown): string => {
  if (!(error instanceof GatewayRequestError)) return 'Webhooks.failure.unavailable';
  const { status, detail } = error;
  if (status === 401 || status === 403) return 'Webhooks.failure.forbidden';
  if (status === 422) return PROBLEMS.get(detail ?? '') ?? 'Webhooks.failure.unavailable';
  if (status === 409) {
    return detail === 'too many webhooks'
      ? 'Webhooks.failure.too_many'
      : 'Webhooks.failure.changed';
  }
  // Revoked by someone else in the meantime.
  return status === 404 ? 'Webhooks.failure.changed' : 'Webhooks.failure.unavailable';
};

/** Whether everything that the Gateway requires is there. */
export const isComplete = ({ name, room_id: roomId, does, instructions }: NewWebhook): boolean =>
  !!name.trim() && !!roomId && (does === 'post' || !!instructions.trim());

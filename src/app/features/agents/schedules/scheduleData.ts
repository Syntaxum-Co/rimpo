import { GatewayRequestError } from '../agentManagerApi';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = typeof DAYS[number];

/** What a schedule makes the agent do. */
export type ScheduleDoes = 'run' | 'standup';

export const ANSWER_MINUTES = [30, 60, 120, 240, 480] as const;

/** What an administrator decides about a schedule; none of it changes later. */
export type NewSchedule = {
  name: string;
  room_id: string;
  agent_id: string;
  does: ScheduleDoes;
  days: Day[];
  /** `HH:MM` in `time_zone`, an IANA name. */
  time: string;
  time_zone: string;
  /** Of what the Gateway itself writes in the room: one of the app's. */
  language: string;
  instructions: string;
  question: string;
  /** Who is asked; nobody named means everyone in the room. */
  people: string[];
  answer_minutes: number;
};

/** A schedule as the Gateway lists it. */
export type Schedule = NewSchedule & {
  id: string;
  next_at: string;
  last_run_at: string | null;
  /** Why the last run came to nothing; a fixed code. */
  problem: string | null;
  paused_at: string | null;
};

export const SCHEDULE_LIMITS = {
  name: 60,
  instructions: 1000,
  question: 500,
  people: 50,
} as const;

export const DOES: Record<ScheduleDoes, { label: string; text: string }> = {
  run: { label: 'Schedules.does.run', text: 'Schedules.does.run_text' },
  standup: { label: 'Schedules.does.standup', text: 'Schedules.does.standup_text' },
};
export const DOES_ORDER: ScheduleDoes[] = ['run', 'standup'];

const PROBLEMS = new Map([
  ['agent_off', 'Webhooks.problem.agent_off'],
  ['agent_account', 'Webhooks.problem.agent_account'],
  ['room_not_joined', 'Webhooks.problem.room_not_joined'],
  ['room_encrypted', 'Schedules.problem.room_encrypted'],
  ['room_not_allowed', 'Webhooks.problem.room_not_allowed'],
  ['provider_unavailable', 'Webhooks.problem.provider_unavailable'],
  ['send_refused', 'Webhooks.problem.send_refused'],
  ['daily_limit', 'Schedules.problem.daily_limit'],
  ['missed', 'Schedules.problem.missed'],
  ['nobody_to_ask', 'Schedules.problem.nobody_to_ask'],
  ['too_many_people', 'Schedules.problem.too_many_people'],
]);

/** Why the last run came to nothing, as a translation key. */
export const scheduleProblem = ({ problem }: Schedule): string | undefined =>
  // A newer Gateway may name a reason that this client doesn't know.
  problem ? PROBLEMS.get(problem) ?? 'Schedules.problem.failed' : undefined;

/** In a few words, as a translation key: what the list has to say about a schedule. */
export const scheduleState = ({ problem, paused_at: pausedAt }: Schedule): string | undefined => {
  if (pausedAt) return 'Schedules.paused';
  // The agent is off, or the server was: nothing failed, and the schedule goes on.
  if (problem === 'missed' || problem === 'agent_off') return 'Schedules.last_skipped';
  return problem ? 'Schedules.last_failed' : undefined;
};

/** What went wrong with a request about a schedule, as a translation key. */
export const scheduleFailure = (error: unknown): string => {
  if (!(error instanceof GatewayRequestError)) return 'Webhooks.failure.unavailable';
  const { status, detail } = error;
  if (status === 401 || status === 403) return 'Schedules.failure.forbidden';
  if (status === 422) return PROBLEMS.get(detail ?? '') ?? 'Webhooks.failure.unavailable';
  if (status === 409 && detail === 'too many schedules') return 'Schedules.failure.too_many';
  return status === 409 || status === 404
    ? 'Schedules.failure.changed'
    : 'Webhooks.failure.unavailable';
};

/** What the Gateway should get, without what was typed for the other kind. */
export const asSent = (draft: NewSchedule): NewSchedule =>
  draft.does === 'run' ? { ...draft, question: '', people: [] } : { ...draft, instructions: '' };

/** Whether everything that the Gateway requires is there. */
export const isComplete = (draft: NewSchedule): boolean =>
  !!draft.name.trim() &&
  !!draft.room_id &&
  draft.days.length > 0 &&
  !!(draft.does === 'run' ? draft.instructions : draft.question).trim();

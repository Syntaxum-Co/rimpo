import { Step } from './plan';

/*
 * Sends the requests of an ordered plan, one at a time. Pure: the calls, the clock and the way
 * errors are read are passed in.
 */

export type FailureReason = 'forbidden' | 'busy' | 'network' | 'no_answer' | 'other';

export type Problem = {
  reason: FailureReason;
  /** How long the server asked to wait, for `busy`. */
  retryAfterMs?: number;
};

export type StepState =
  | { state: 'waiting' }
  | { state: 'working' }
  | { state: 'done' }
  | { state: 'failed'; reason: FailureReason };

export type Progress = {
  states: ReadonlyMap<string, StepState>;
  /** Set while holding back because the server asked to. */
  waitingMs?: number;
};

// A server that keeps refusing, or asks for more patience than a dialog has, is a failure to
// show and retry later. Nothing is ever sent before the time the server gave.
const MAX_REFUSALS = 10;
const MAX_WAIT_MS = 2 * 60 * 1000;
const FIRST_GUESS_MS = 1000;

type RunOptions = {
  steps: readonly Step[];
  act: (step: Step) => Promise<unknown>;
  /** Whether the server already has the person out (or blocked) there. */
  isDone: (step: Step) => Promise<boolean>;
  explain: (error: unknown) => Problem;
  /** Resolves after the time, or early when the signal aborts. */
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Stops before the next request; one already sent is waited for, so its result is known. */
  signal: AbortSignal;
  onProgress: (progress: Progress) => void;
};

/**
 * Runs every step, going on past failures. Steps still `waiting` in the result were never
 * done: the run was stopped before them.
 */
export const runSteps = async ({
  steps,
  act,
  isDone,
  explain,
  sleep,
  signal,
  onProgress,
}: RunOptions): Promise<ReadonlyMap<string, StepState>> => {
  const states = new Map<string, StepState>(steps.map(({ id }) => [id, { state: 'waiting' }]));
  const report = (waitingMs?: number) => onProgress({ states: new Map(states), waitingMs });

  const perform = async (step: Step, refusals = 0): Promise<StepState> => {
    if (signal.aborted) return { state: 'waiting' };
    try {
      await act(step);
      return { state: 'done' };
    } catch (error) {
      const { reason, retryAfterMs } = explain(error);
      if (reason === 'busy') {
        const wait = retryAfterMs ?? FIRST_GUESS_MS * 2 ** refusals;
        if (refusals >= MAX_REFUSALS || wait > MAX_WAIT_MS) return { state: 'failed', reason };
        report(wait);
        await sleep(wait, signal);
        report();
        return perform(step, refusals + 1);
      }
      // The answer may have been lost, or the person left meanwhile: ask before calling it failed.
      const done = await isDone(step).catch(() => false);
      return done ? { state: 'done' } : { state: 'failed', reason };
    }
  };

  for (let i = 0; i < steps.length && !signal.aborted; i += 1) {
    const step = steps[i];
    states.set(step.id, { state: 'working' });
    report();
    // One at a time: the order is what keeps the person from coming back in between.
    // eslint-disable-next-line no-await-in-loop
    states.set(step.id, await perform(step));
    report();
  }
  return new Map(states);
};

import { describe, expect, it, vi } from 'vitest';
import { Problem, runSteps, Progress, StepState } from './run';
import { Step } from './plan';

const steps = (...list: string[]): Step[] => list.map((id) => ({ id, action: 'kick' }));

class Refused extends Error {
  constructor(public problem: Problem) {
    super('refused');
  }
}
const limited = (retryAfterMs?: number) => new Refused({ reason: 'busy', retryAfterMs });
const forbidden = () => new Refused({ reason: 'forbidden' });

const run = async (
  list: Step[],
  act: (step: Step) => Promise<unknown>,
  over: Partial<Parameters<typeof runSteps>[0]> = {}
) => {
  const seen: Progress[] = [];
  const sleep = vi.fn<(ms: number, signal: AbortSignal) => Promise<void>>(async () => undefined);
  const result = await runSteps({
    steps: list,
    act,
    isDone: async () => false,
    explain: (error) => (error as Refused).problem,
    sleep,
    signal: new AbortController().signal,
    onProgress: (progress) => seen.push(progress),
    ...over,
  });
  return { result, seen, sleep };
};
const states = (result: ReadonlyMap<string, StepState>) =>
  Object.fromEntries(Array.from(result, ([id, { state }]) => [id, state]));

describe('runSteps', () => {
  it('does one step at a time, in order', async () => {
    const calls: string[] = [];
    let open = 0;
    const { result } = await run(steps('team', 'a', 'b'), async ({ id }) => {
      open += 1;
      expect(open).toBe(1);
      await Promise.resolve();
      open -= 1;
      calls.push(id);
    });
    expect(calls).toEqual(['team', 'a', 'b']);
    expect(states(result)).toEqual({ team: 'done', a: 'done', b: 'done' });
  });

  it('goes on after a failure and says why it failed', async () => {
    const { result } = await run(steps('a', 'b', 'c'), async ({ id }) => {
      if (id === 'b') throw forbidden();
    });
    expect(states(result)).toEqual({ a: 'done', b: 'failed', c: 'done' });
    expect(result.get('b')).toEqual({ state: 'failed', reason: 'forbidden' });
  });

  it('waits as long as the server asks, then repeats the same step', async () => {
    const act = vi
      .fn<(step: Step) => Promise<void>>()
      .mockRejectedValueOnce(limited(1500))
      .mockResolvedValue(undefined);
    const { result, sleep, seen } = await run(steps('a', 'b'), act);
    expect(act.mock.calls.map(([{ id }]) => id)).toEqual(['a', 'a', 'b']);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1500]);
    expect(seen.some(({ waitingMs }) => waitingMs === 1500)).toBe(true);
    expect(seen[seen.length - 1].waitingMs).toBeUndefined();
    expect(states(result)).toEqual({ a: 'done', b: 'done' });
  });

  it('waits longer each time when the server names no time', async () => {
    let refusals = 3;
    const { sleep } = await run(steps('a'), async () => {
      refusals -= 1;
      if (refusals >= 0) throw limited();
    });
    const waits = sleep.mock.calls.map(([ms]) => ms);
    expect(waits).toHaveLength(3);
    expect(waits[1]).toBeGreaterThan(waits[0]);
    expect(waits[2]).toBeGreaterThan(waits[1]);
  });

  it('gives up on a step the server keeps refusing, or puts off for too long', async () => {
    const { result, sleep } = await run(steps('a'), async () => {
      throw limited(10);
    });
    expect(result.get('a')).toEqual({ state: 'failed', reason: 'busy' });
    expect(sleep.mock.calls.length).toBeLessThan(20);

    const long = await run(steps('a'), async () => {
      throw limited(60 * 60 * 1000);
    });
    expect(long.sleep).not.toHaveBeenCalled();
    expect(long.result.get('a')).toEqual({ state: 'failed', reason: 'busy' });
  });

  it('counts a failed call as done when the person is already out', async () => {
    const { result } = await run(
      steps('a', 'b'),
      async () => {
        throw new Refused({ reason: 'network' });
      },
      { isDone: async ({ id }) => id === 'a' }
    );
    expect(states(result)).toEqual({ a: 'done', b: 'failed' });
  });

  it('keeps the first reason when that check fails too', async () => {
    const { result } = await run(
      steps('a'),
      async () => {
        throw new Refused({ reason: 'network' });
      },
      {
        isDone: async () => {
          throw forbidden();
        },
      }
    );
    expect(result.get('a')).toEqual({ state: 'failed', reason: 'network' });
  });

  it('when stopped, finishes the call it sent and leaves the rest', async () => {
    const stop = new AbortController();
    const act = vi.fn(async ({ id }: Step) => {
      if (id === 'a') stop.abort();
    });
    const { result } = await run(steps('a', 'b', 'c'), act, { signal: stop.signal });
    expect(act).toHaveBeenCalledTimes(1);
    expect(states(result)).toEqual({ a: 'done', b: 'waiting', c: 'waiting' });
  });

  it('when stopped during a wait, does not repeat the step', async () => {
    const stop = new AbortController();
    const act = vi.fn(async () => {
      throw limited(5000);
    });
    const { result } = await run(steps('a', 'b'), act, {
      signal: stop.signal,
      sleep: async () => stop.abort(),
    });
    expect(act).toHaveBeenCalledTimes(1);
    expect(states(result)).toEqual({ a: 'waiting', b: 'waiting' });
  });
});

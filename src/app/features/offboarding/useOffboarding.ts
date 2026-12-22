import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { orderedSteps, Place, sortPlaces, waysBack } from './plan';
import { explainError, PlacesRead, readMembership, readPlaces, withDeadline } from './readPlaces';
import { runSteps, StepState } from './run';

export type OffboardingPhase = 'loading' | 'review' | 'running' | 'result';

const NOTHING: PlacesRead = { places: [], doors: [] };
const NO_STATES: ReadonlyMap<string, StepState> = new Map();

/** Resolves after the time, or as soon as the run is stopped. */
const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    const stopEarly = () => {
      window.clearTimeout(timer);
      resolve();
    };
    if (signal.aborted) stopEarly();
    else signal.addEventListener('abort', stopEarly, { once: true });
  });

/**
 * One removal, from looking up where the person is to the last answer. Leaving the page or
 * unmounting stops it before the next request; what was sent stays done, and opening it again
 * reads the places that are left from the server.
 */
export const useOffboarding = (spaceId: string, userId: string) => {
  const mx = useMatrixClient();
  const [phase, setPhase] = useState<OffboardingPhase>('loading');
  const [read, setRead] = useState<PlacesRead>(NOTHING);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [block, setBlock] = useState(false);
  const [reason, setReason] = useState('');
  const [states, setStates] = useState(NO_STATES);
  const [waitingMs, setWaitingMs] = useState<number>();
  const [stopping, setStopping] = useState(false);
  const [readCount, setReadCount] = useState(0);
  const abort = useRef<AbortController>();

  useEffect(() => {
    let current = true;
    setPhase('loading');
    readPlaces(mx, spaceId, userId)
      .catch(() => NOTHING)
      .then((places) => {
        if (!current) return;
        setRead(places);
        setSelected(new Set(sortPlaces(places.places).targets.map(({ id }) => id)));
        setPhase('review');
      });
    return () => {
      current = false;
    };
  }, [mx, spaceId, userId, readCount]);

  useEffect(() => () => abort.current?.abort(), []);

  const running = phase === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  const { targets, left } = useMemo(() => sortPlaces(read.places), [read]);
  const chosen = useMemo(() => targets.filter(({ id }) => selected.has(id)), [targets, selected]);
  const steps = useMemo(() => orderedSteps(chosen, block), [chosen, block]);

  const start = useCallback(async () => {
    if (abort.current) return;
    const todo = steps.filter(({ id }) => states.get(id)?.state !== 'done');
    if (todo.length === 0) return;
    const controller = new AbortController();
    abort.current = controller;
    const note = reason.trim() || undefined;
    const merge = (next: ReadonlyMap<string, StepState>) => new Map([...states, ...next]);
    setStopping(false);
    setPhase('running');
    const result = await runSteps({
      steps: todo,
      act: ({ id, action }) =>
        withDeadline(action === 'ban' ? mx.ban(id, userId, note) : mx.kick(id, userId, note)),
      isDone: async ({ id, action }) => {
        const membership = await readMembership(mx, id, userId);
        if (action === 'ban') return membership === 'ban';
        return membership === undefined || membership === 'leave' || membership === 'ban';
      },
      explain: explainError,
      sleep,
      signal: controller.signal,
      onProgress: (progress) => {
        setStates(merge(progress.states));
        setWaitingMs(progress.waitingMs);
      },
    });
    abort.current = undefined;
    setStates(merge(result));
    setWaitingMs(undefined);
    setStopping(false);
    setPhase('result');
  }, [mx, userId, steps, states, reason]);

  /** Sends nothing more. The request already sent is waited for, then the result is shown. */
  const stop = useCallback(() => {
    if (!abort.current) return;
    setStopping(true);
    abort.current.abort();
  }, []);

  const toggle = useCallback((id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(
    (all: boolean) => setSelected(new Set(all ? targets.map(({ id }) => id) : [])),
    [targets]
  );

  const checkAgain = useCallback(() => setReadCount((count) => count + 1), []);

  const isDone = useCallback((id: string) => states.get(id)?.state === 'done', [states]);
  const done: Place[] = useMemo(() => chosen.filter(({ id }) => isDone(id)), [chosen, isDone]);

  // Before: what the choice would leave open. After: what really is open.
  const back = useMemo(() => {
    const removed = phase === 'result' ? done : chosen;
    const banned = steps.filter(
      ({ id, action }) => action === 'ban' && removed.some((place) => place.id === id)
    );
    return waysBack(
      [...read.places, ...read.doors],
      new Set(removed.map(({ id }) => id)),
      new Set(banned.map(({ id }) => id))
    );
  }, [phase, done, chosen, steps, read]);

  return {
    phase,
    stopping,
    waitingMs,
    places: read.places,
    targets,
    left,
    chosen,
    steps,
    done,
    states,
    selected,
    back,
    block,
    reason,
    toggle,
    selectAll,
    setBlock,
    setReason,
    checkAgain,
    start,
    stop,
  };
};

export type Offboarding = ReturnType<typeof useOffboarding>;

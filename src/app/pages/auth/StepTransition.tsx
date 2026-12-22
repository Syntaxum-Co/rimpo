import React, { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import * as css from './styles.css';
import { duration, easing } from '../../styles/Motion.css';

const EXIT_DURATION = parseInt(duration.Base, 10);
const ENTER_DURATION = parseInt(duration.Slow, 10);

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

type Phase = 'idle' | 'enter' | 'exit';

type StepTransitionProps = {
  stepKey: string;
  children: ReactNode;
  /** `x` slides sideways (phones), forwards unless `back` is set; `y` is the desktop default. */
  axis?: 'x' | 'y';
  back?: boolean;
};

const AXIS_CLASSES = {
  y: { exit: css.StepExit, enter: css.StepEnter },
  x: { exit: css.StepExitX, enter: css.StepEnterX },
  xBack: { exit: css.StepExitXBack, enter: css.StepEnterXBack },
};

/**
 * Switches the card content between steps: the old step fades and slides up,
 * then the new one fades in from below. The wrapper follows
 * the content's height so the card resizes smoothly.
 */
export function StepTransition({ stepKey, children, axis = 'y', back }: StepTransitionProps) {
  const [state, setState] = useState<{ key: string; phase: Phase }>({
    key: stepKey,
    phase: 'idle',
  });
  const lastRef = useRef<ReactNode>(children);
  const latestKeyRef = useRef(stepKey);
  latestKeyRef.current = stepKey;
  if (state.key === stepKey) lastRef.current = children;

  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    if (state.key === stepKey) return undefined;
    if (reducedMotion()) {
      setState({ key: stepKey, phase: 'idle' });
      return undefined;
    }
    setState((s) => (s.phase === 'exit' ? s : { ...s, phase: 'exit' }));
    const timer = window.setTimeout(
      () => setState({ key: latestKeyRef.current, phase: 'enter' }),
      EXIT_DURATION
    );
    return () => window.clearTimeout(timer);
  }, [stepKey, state.key]);

  useLayoutEffect(() => {
    if (state.phase !== 'enter') return undefined;
    const timer = window.setTimeout(
      () => setState((s) => (s.phase === 'enter' ? { ...s, phase: 'idle' } : s)),
      ENTER_DURATION
    );
    return () => window.clearTimeout(timer);
  }, [state]);

  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner) return undefined;
    const measure = () => setHeight(inner.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [state.key]);

  const classes = AXIS_CLASSES[axis === 'x' && back ? 'xBack' : axis];
  let className: string | undefined;
  if (state.key !== stepKey || state.phase === 'exit') className = classes.exit;
  else if (state.phase === 'enter') className = classes.enter;
  if (reducedMotion()) className = undefined;

  return (
    <div
      style={{
        height,
        transition: reducedMotion() ? undefined : `height ${duration.Slow} ${easing.Standard}`,
        overflow: height === undefined ? undefined : 'hidden',
        // Keep focus rings of the content visible inside the clipped wrapper.
        margin: -4,
        padding: 4,
        boxSizing: 'content-box',
      }}
    >
      <div ref={innerRef} key={state.key} className={className}>
        {state.key === stepKey ? children : lastRef.current}
      </div>
    </div>
  );
}

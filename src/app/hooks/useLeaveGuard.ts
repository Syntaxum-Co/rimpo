import { createContext, MutableRefObject, useContext, useLayoutEffect } from 'react';

/** Asks before unsaved changes are lost, then goes on with `then` if the person agrees. */
export type LeaveGuard = (then: () => void) => void;

/** Set by a window that can be closed from outside its content, such as `Modal500`. */
export const LeaveGuardContext = createContext<
  MutableRefObject<LeaveGuard | undefined> | undefined
>(undefined);

/** While `guard` is given, leaving the window or its section goes through it. */
export const useLeaveGuard = (guard: LeaveGuard | undefined) => {
  const holder = useContext(LeaveGuardContext);
  useLayoutEffect(() => {
    if (!holder || !guard) return undefined;
    holder.current = guard;
    return () => {
      if (holder.current === guard) holder.current = undefined;
    };
  }, [holder, guard]);
};

/** Runs what takes the person away from the current section, once nothing would be lost. */
export const useGuardedLeave = (): LeaveGuard => {
  const holder = useContext(LeaveGuardContext);
  return (then) => {
    if (holder?.current) holder.current(then);
    else then();
  };
};

import React, { ReactNode, useRef } from 'react';
import FocusTrap from 'focus-trap-react';
import { Modal, Overlay, OverlayBackdrop, OverlayCenter } from 'folds';
import { LeaveGuard, LeaveGuardContext } from '../hooks/useLeaveGuard';
import { stopPropagation } from '../utils/keyboard';

type Modal500Props = {
  requestClose: () => void;
  children: ReactNode;
};
export function Modal500({ requestClose, children }: Modal500Props) {
  const guard = useRef<LeaveGuard>();
  /** Whether to close now. If something would be lost, asks once the event is over. */
  const mayClose = (event: Event): boolean => {
    if (!guard.current) return true;
    // The trap asks on press and again on click.
    if (event.type === 'click' || event.type === 'keydown') {
      window.setTimeout(() => guard.current?.(requestClose));
    }
    return false;
  };

  return (
    <LeaveGuardContext.Provider value={guard}>
      <Overlay open backdrop={<OverlayBackdrop />}>
        <OverlayCenter>
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              clickOutsideDeactivates: mayClose,
              onDeactivate: requestClose,
              escapeDeactivates: (event) => stopPropagation(event) && mayClose(event),
            }}
          >
            <Modal size="500" variant="Background">
              {children}
            </Modal>
          </FocusTrap>
        </OverlayCenter>
      </Overlay>
    </LeaveGuardContext.Provider>
  );
}

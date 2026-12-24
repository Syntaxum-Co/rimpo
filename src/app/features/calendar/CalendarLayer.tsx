import React, { ReactNode } from 'react';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { BottomSheet } from '../../pages/client/phone/chrome';
import { BackLayer } from '../../pages/client/phone/chrome/useBackLayer';
import * as readingCss from '../agents/reading/Reading.css';
import { StepDialog } from '../tasks/TaskDialog';

type CalendarLayerProps = {
  open: boolean;
  title: string;
  onBack?: () => void;
  /** How many steps back there are, one for each layer under this one. */
  steps?: number;
  onClose: () => void;
  children: ReactNode;
};

/** A sheet on phones and a dialog on the desktop. Back leaves a step first. */
export function CalendarLayer({
  open,
  title,
  onBack,
  steps = onBack ? 1 : 0,
  onClose,
  children,
}: CalendarLayerProps) {
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  if (mobile) {
    return (
      <>
        <BottomSheet open={open} onBack={onBack} onClose={onClose} title={title}>
          {children}
        </BottomSheet>
        {Array.from({ length: open ? steps : 0 }, (_, step) => (
          <BackLayer key={step} open onClose={() => onBack?.()} />
        ))}
      </>
    );
  }
  if (!open) return null;
  return (
    <StepDialog title={title} onBack={onBack} onClose={onClose}>
      <div className={readingCss.DialogBody}>{children}</div>
    </StepDialog>
  );
}

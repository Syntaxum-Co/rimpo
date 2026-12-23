import React, { ReactNode } from 'react';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { BottomSheet } from '../../pages/client/phone/chrome';
import { useBackLayer } from '../../pages/client/phone/chrome/useBackLayer';
import * as readingCss from '../agents/reading/Reading.css';
import { StepDialog } from '../tasks/TaskDialog';

type CalendarLayerProps = {
  open: boolean;
  title: string;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
};

/** A sheet on phones and a dialog on the desktop. Back leaves a step first. */
export function CalendarLayer({ open, title, onBack, onClose, children }: CalendarLayerProps) {
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  useBackLayer(mobile && open && !!onBack, () => onBack?.());
  if (mobile) {
    return (
      <BottomSheet open={open} onClose={onClose} title={title}>
        {children}
      </BottomSheet>
    );
  }
  if (!open) return null;
  return (
    <StepDialog title={title} onBack={onBack} onClose={onClose}>
      <div className={readingCss.DialogBody}>{children}</div>
    </StepDialog>
  );
}

import React, { ReactNode } from 'react';
import { Box } from 'folds';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import * as css from '../../components/page/style.css';
import { PhoneShell } from './phone/PhoneShell';

type ClientLayoutProps = {
  nav: ReactNode;
  children: ReactNode;
};
export function ClientLayout({ nav, children }: ClientLayoutProps) {
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  // Phones get their own frame and bottom navigation instead of the sidebar.
  if (mobile) return <PhoneShell>{children}</PhoneShell>;
  return (
    <Box grow="Yes" className={css.Workspace}>
      <Box shrink="No">{nav}</Box>
      <div className={css.ContentPanel}>{children}</div>
    </Box>
  );
}

import React, { ReactNode } from 'react';
import { Box } from 'folds';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';

type ClientLayoutProps = {
  nav: ReactNode;
  children: ReactNode;
};
export function ClientLayout({ nav, children }: ClientLayoutProps) {
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  if (mobile) {
    return (
      <Box grow="Yes" direction="Column">
        <Box grow="Yes">{children}</Box>
        <Box shrink="No">{nav}</Box>
      </Box>
    );
  }
  return (
    <Box grow="Yes">
      <Box shrink="No">{nav}</Box>
      <Box grow="Yes">{children}</Box>
    </Box>
  );
}

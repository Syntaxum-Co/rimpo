import React from 'react';
import logo from '../../../../public/rimpo-logo.svg';
import logoDark from '../../../../public/rimpo-logo-dark.svg';
import { ThemeKind } from '../../hooks/useTheme';

export function RimpoWordmark({ kind, height }: { kind: ThemeKind; height: number }) {
  return (
    <img
      src={kind === ThemeKind.Dark ? logoDark : logo}
      alt="Rimpo"
      width={Math.round((height * 327) / 108)}
      height={height}
    />
  );
}

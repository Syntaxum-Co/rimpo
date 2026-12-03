import React from 'react';
import { Line, config, toRem } from 'folds';

export function SidebarStackSeparator() {
  return (
    <Line
      role="separator"
      style={{
        width: toRem(20),
        margin: `${config.space.S100} auto`,
        opacity: config.opacity.P300,
      }}
      variant="Background"
      size="300"
    />
  );
}

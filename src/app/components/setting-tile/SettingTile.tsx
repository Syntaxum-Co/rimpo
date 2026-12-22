import React, { cloneElement, ComponentProps, isValidElement, ReactNode, useId } from 'react';
import { Box, Switch, Text } from 'folds';
import { BreakWord } from '../../styles/Text.css';

type SettingTileProps = {
  title?: ReactNode;
  description?: ReactNode;
  before?: ReactNode;
  after?: ReactNode;
  children?: ReactNode;
};
export function SettingTile({ title, description, before, after, children }: SettingTileProps) {
  const titleId = useId();
  // A switch takes the tile's title as its accessible name.
  const control =
    title && isValidElement<ComponentProps<typeof Switch>>(after) && after.type === Switch
      ? cloneElement(after, { 'aria-labelledby': after.props['aria-labelledby'] ?? titleId })
      : after;
  return (
    <Box alignItems="Center" gap="300">
      {before && <Box shrink="No">{before}</Box>}
      <Box grow="Yes" direction="Column" gap="100">
        {title && (
          <Text id={titleId} className={BreakWord} size="T300">
            {title}
          </Text>
        )}
        {description && (
          <Text className={BreakWord} size="T200" priority="300">
            {description}
          </Text>
        )}
        {children}
      </Box>
      {control && <Box shrink="No">{control}</Box>}
    </Box>
  );
}

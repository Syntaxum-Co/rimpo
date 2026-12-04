import React from 'react';
import { Box, Icon, color, Text } from 'folds';
import { Icons } from '../../icons';

type FieldErrorProps = {
  message: string;
  /** Announce the message as soon as it appears (phones). */
  alert?: boolean;
};

export function FieldError({ message, alert }: FieldErrorProps) {
  return (
    <Box
      style={{ color: color.Critical.Main }}
      alignItems="Center"
      gap="100"
      role={alert ? 'alert' : undefined}
    >
      <Icon size="50" filled src={Icons.Warning} />
      <Text size="T200">
        <b>{message}</b>
      </Text>
    </Box>
  );
}

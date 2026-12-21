import React from 'react';
import { Box, Icon, color, Text } from 'folds';
import { Icons } from '../../icons';

type FieldErrorProps = {
  message: string;
};

export function FieldError({ message }: FieldErrorProps) {
  return (
    <Box style={{ color: color.Critical.Main }} alignItems="Center" gap="100" role="alert">
      <Icon size="50" filled src={Icons.Warning} />
      <Text size="T200">
        <b>{message}</b>
      </Text>
    </Box>
  );
}

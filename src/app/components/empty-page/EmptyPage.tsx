import React, { ReactNode } from 'react';
import { Box, Icon, IconSrc, Text, toRem } from 'folds';

type EmptyPageProps = {
  icon: IconSrc;
  title: string;
  text: string;
  /** What to do next, if there is something. */
  children?: ReactNode;
};

/** A desktop page with nothing to list: icon, title and one line, centred. */
export function EmptyPage({ icon, title, text, children }: EmptyPageProps) {
  return (
    <Box direction="Column" alignItems="Center" gap="200" style={{ padding: `${toRem(40)} 0` }}>
      <Icon size="600" src={icon} />
      <Text as="h2" size="H4" align="Center">
        {title}
      </Text>
      <Text size="T300" priority="400" align="Center">
        {text}
      </Text>
      {children}
    </Box>
  );
}

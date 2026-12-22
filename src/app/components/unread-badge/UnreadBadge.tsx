import React, { CSSProperties, ReactNode, useCallback } from 'react';
import { Box, Badge, toRem, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Unread } from '../../../types/matrix/room';
import { millify } from '../../plugins/millify';
import { rimpoAccent } from '../../../colors.css';

/** "3 unread", "1 unread, mentions you", or "Unread" for messages the server does not count. */
export const useUnreadLabel = () => {
  const { t } = useTranslation();
  return useCallback(
    ({ total, highlight }: Pick<Unread, 'total' | 'highlight'>): string => {
      if (total === 0) return t('Desktop.shell.unread_dot');
      return t(highlight > 0 ? 'Desktop.shell.unread_mention' : 'Desktop.shell.unread', {
        count: total,
      });
    },
    [t]
  );
};

type UnreadBadgeProps = {
  /** Something unread mentions you: the badge is coral instead of neutral. */
  highlight?: boolean;
  count: number;
};
const styles: CSSProperties = {
  minWidth: toRem(16),
};
export function UnreadBadgeCenter({ children }: { children: ReactNode }) {
  return (
    <Box as="span" style={styles} shrink="No" alignItems="Center" justifyContent="Center">
      {children}
    </Box>
  );
}

export function UnreadBadge({ highlight, count }: UnreadBadgeProps) {
  return (
    <Badge
      // A count is quiet; the dot has no number to say it, so it keeps the mint.
      variant={count > 0 ? 'Secondary' : 'Primary'}
      size={count > 0 ? '400' : '200'}
      fill={count > 0 && !highlight ? 'Soft' : 'Solid'}
      radii="Pill"
      outlined={false}
      style={
        highlight ? { backgroundColor: rimpoAccent.Main, color: rimpoAccent.OnMain } : undefined
      }
    >
      {count > 0 && (
        <Text as="span" size="L400" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {millify(count)}
        </Text>
      )}
    </Badge>
  );
}

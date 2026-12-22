import React from 'react';
import { Box, Button, color, Menu, Spinner, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import * as css from './SaveBar.css';

type SaveBarProps = {
  /** What is waiting to be saved. */
  text?: string;
  failed: boolean;
  saving: boolean;
  /** Holds the buttons back while something on the page is still being edited. */
  disabled?: boolean;
  /** The changes delete something. */
  destructive?: boolean;
  onReset: () => void;
  onSave: () => void;
};

/** Stays in view while a page has unsaved changes: say so, discard them or save them. */
export function SaveBar({
  text,
  failed,
  saving,
  disabled,
  destructive,
  onReset,
  onSave,
}: SaveBarProps) {
  const { t } = useTranslation();
  const variant = destructive ? 'Critical' : 'Primary';

  return (
    <Menu className={css.SaveBar} variant="Surface">
      <Box alignItems="Center" gap="400">
        <Box grow="Yes" direction="Column" role="status">
          <Text size="T300" style={{ color: failed ? color.Critical.Main : undefined }}>
            {failed ? t('Pages.manage.save_failed') : text ?? t('Pages.manage.unsaved')}
          </Text>
        </Box>
        <Box shrink="No" gap="200">
          <Button
            size="300"
            variant={variant}
            fill="None"
            radii="300"
            disabled={disabled || saving}
            onClick={onReset}
          >
            <Text size="B300">{t('Pages.manage.discard')}</Text>
          </Button>
          <Button
            size="300"
            variant={variant}
            radii="300"
            disabled={disabled || saving}
            before={saving && <Spinner variant={variant} fill="Solid" size="100" />}
            onClick={onSave}
          >
            <Text size="B300">
              {destructive ? t('Pages.manage.delete') : t('Pages.manage.save_changes')}
            </Text>
          </Button>
        </Box>
      </Box>
    </Menu>
  );
}

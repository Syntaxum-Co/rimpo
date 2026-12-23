import React, { ReactNode } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  config,
  Dialog,
  Icon,
  IconButton,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
} from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { stopPropagation } from '../../utils/keyboard';
import * as css from './webhooks/Webhooks.css';

/** Desktop's face of the phone's sheet, for something to read rather than answer. */
export function DetailsDialog({
  title,
  actions,
  children,
  onClose,
}: {
  title: string;
  actions: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog
            role="dialog"
            aria-modal="true"
            aria-label={title}
            variant="Surface"
            style={{
              width: 'min(32rem, calc(100vw - 2rem))',
              maxHeight: 'calc(100vh - 2rem)',
              overflowY: 'auto',
            }}
          >
            <Box direction="Column" gap="400" style={{ padding: config.space.S400 }}>
              <Box alignItems="Center" gap="200">
                <Box grow="Yes" style={{ minWidth: 0 }}>
                  <Text as="h2" size="H4" truncate>
                    {title}
                  </Text>
                </Box>
                <IconButton
                  type="button"
                  size="300"
                  radii="300"
                  variant="Surface"
                  aria-label={t('Pages.settings.close')}
                  onClick={onClose}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              </Box>
              <div className={css.stack}>{children}</div>
              <Box gap="200" justifyContent="End" wrap="Wrap">
                {actions}
              </Box>
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

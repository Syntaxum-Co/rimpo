import React, { FormEvent, ReactNode } from 'react';
import FocusTrap from 'focus-trap-react';
import { Box, Button, Dialog, Overlay, OverlayBackdrop, OverlayCenter, Text, config } from 'folds';
import { useTranslation } from 'react-i18next';
import { stopPropagation } from '../../utils/keyboard';
import * as css from './manager/agentForm.css';

type ConfirmDialogProps = {
  title: string;
  text: ReactNode;
  /** A field the question needs. */
  children?: ReactNode;
  error?: string;
  action: string;
  busyAction?: string;
  busy?: boolean;
  critical?: boolean;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
};

/** Desktop's face of the phone's `ConfirmSheet`: a question, Cancel and the action. */
export function ConfirmDialog({
  title,
  text,
  children,
  error,
  action,
  busyAction,
  busy,
  critical,
  cancelLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // The dialog can sit inside another form, which React's events would reach.
    event.stopPropagation();
    if (!busy) onConfirm();
  };
  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: children ? undefined : false,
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
              width: 'min(28rem, calc(100vw - 2rem))',
              maxHeight: 'calc(100vh - 2rem)',
              overflowY: 'auto',
            }}
          >
            <Box
              as="form"
              direction="Column"
              gap="400"
              style={{ padding: config.space.S400 }}
              onSubmit={submit}
            >
              <Text as="h2" size="H4">
                {title}
              </Text>
              <Text size="T300">{text}</Text>
              {children}
              {error && (
                <Text role="alert" size="T300" className={css.problem}>
                  {error}
                </Text>
              )}
              <Box gap="200" justifyContent="End" wrap="Wrap">
                <Button type="button" radii="300" variant="Secondary" fill="Soft" onClick={onClose}>
                  <Text size="B400">{cancelLabel ?? t('Pages.settings.cancel')}</Text>
                </Button>
                <Button
                  type="submit"
                  radii="300"
                  variant={critical ? 'Critical' : 'Primary'}
                  aria-disabled={busy}
                >
                  <Text size="B400">{busy && busyAction ? busyAction : action}</Text>
                </Button>
              </Box>
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

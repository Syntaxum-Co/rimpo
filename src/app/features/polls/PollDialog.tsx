import React, { ReactNode, useRef } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  config,
  Dialog,
  Header,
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
import { RiseIn } from '../../styles/Motion.css';
import * as css from './Poll.css';

type PollDialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
};

/** Desktop: the dialog of everything a poll opens. */
export function PollDialog({ title, onClose, children, actions }: PollDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            // Where one writes, or else the first button.
            initialFocus: () => ref.current?.querySelector('textarea') ?? undefined,
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog
            ref={ref}
            variant="Surface"
            className={`${css.dialog} ${RiseIn}`}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <Header
              style={{
                flexShrink: 0,
                padding: `0 ${config.space.S200} 0 ${config.space.S400}`,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text as="h2" size="H4">
                  {title}
                </Text>
              </Box>
              <IconButton size="300" radii="300" aria-label={t('Polls.close')} onClick={onClose}>
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <div className={css.dialogBody}>{children}</div>
            {actions && <div className={css.actions}>{actions}</div>}
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

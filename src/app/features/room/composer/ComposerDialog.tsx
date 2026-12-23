import React, { ComponentType, ReactNode } from 'react';
import {
  Box,
  Dialog,
  Header,
  Icon,
  IconButton,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
  config,
  toRem,
} from 'folds';
import FocusTrap from 'focus-trap-react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { RiseIn } from '../../../styles/Motion.css';

type PanelFrameProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};
/** What holds a panel of the composer: this dialog, or a bottom sheet on phones. */
export type PanelFrame = ComponentType<PanelFrameProps>;

export function ComposerDialog({ open, onClose, title, children }: PanelFrameProps) {
  const { t } = useTranslation();
  if (!open) return null;

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            // From its fields too, unless Escape is for the input method.
            escapeDeactivates: (evt) => {
              if (evt.isComposing) return false;
              evt.stopPropagation();
              return true;
            },
          }}
        >
          <Dialog
            variant="Surface"
            className={RiseIn}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            style={{ width: `min(${toRem(440)}, calc(100vw - 2rem))` }}
          >
            <Header
              style={{ padding: `0 ${config.space.S200} 0 ${config.space.S400}` }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text as="h2" size="H4">
                  {title}
                </Text>
              </Box>
              <IconButton
                size="300"
                radii="300"
                aria-label={t('Room.forward.close')}
                onClick={onClose}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            {children}
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

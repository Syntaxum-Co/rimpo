import React from 'react';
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
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { stopPropagation } from '../../../utils/keyboard';
import { RiseIn } from '../../../styles/Motion.css';
import { forwardMessageAtom } from './forwardMessageAtom';
import { ForwardPicker } from './ForwardPicker';

/** Desktop: where a message is forwarded to. */
export function ForwardDialog() {
  const { t } = useTranslation();
  const [message, setMessage] = useAtom(forwardMessageAtom);
  const close = () => setMessage(undefined);
  if (!message) return null;

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            onDeactivate: close,
            clickOutsideDeactivates: true,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog
            variant="Surface"
            className={RiseIn}
            role="dialog"
            aria-modal="true"
            aria-label={t('Room.forward.title')}
            style={{ width: `min(${toRem(440)}, calc(100vw - 2rem))` }}
          >
            <Header
              style={{ padding: `0 ${config.space.S200} 0 ${config.space.S400}` }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text as="h2" size="H4">
                  {t('Room.forward.title')}
                </Text>
              </Box>
              <IconButton
                size="300"
                radii="300"
                aria-label={t('Room.forward.close')}
                onClick={close}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <ForwardPicker room={message.room} mEvent={message.mEvent} onDone={close} />
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

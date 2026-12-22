import React, { useRef } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  Button,
  config,
  Dialog,
  Header,
  Icon,
  IconButton,
  Input,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Switch,
  Text,
} from 'folds';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { stopPropagation } from '../../utils/keyboard';
import { OffboardBody } from './OffboardBody';
import { MAX_REASON } from './limits';
import { useOffboarding } from './useOffboarding';
import { usePlaceText } from './usePlaceText';
import * as css from './offboarding.css';

type OffboardDialogProps = {
  space: Room;
  userId: string;
  name: string;
  onClose: () => void;
};

/** Desktop: remove a person from a space and the chosen rooms in it. */
export function OffboardDialog({ space, userId, name, onClose }: OffboardDialogProps) {
  const { t } = useTranslation();
  const o = useOffboarding(space.roomId, userId);
  const { counted } = usePlaceText(o);
  const left = o.steps.length - o.done.length;
  const failed = o.steps.some(({ id }) => o.states.get(id)?.state === 'failed');

  // Closing while it runs stops it and stays, to say what was done. The trap reads its options
  // once, so they go through a ref.
  const close = () => (o.phase === 'running' ? o.stop() : onClose());
  const live = useRef({ close, running: false });
  live.current = { close, running: o.phase === 'running' };

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: onClose,
            clickOutsideDeactivates: () => !live.current.running,
            escapeDeactivates: (event) => {
              stopPropagation(event);
              if (!live.current.running) return true;
              live.current.close();
              return false;
            },
          }}
        >
          <Dialog
            variant="Surface"
            className={css.dialog}
            role="dialog"
            aria-modal="true"
            aria-label={t('Offboarding.title', { name })}
          >
            <Header
              style={{
                flexShrink: 0,
                padding: `0 ${config.space.S200} 0 ${config.space.S400}`,
                borderBottomWidth: config.borderWidth.B300,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text size="H4" truncate>
                  {t('Offboarding.title', { name })}
                </Text>
              </Box>
              <IconButton
                size="300"
                radii="300"
                onClick={close}
                aria-label={t('Offboarding.close')}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <div className={css.scroll}>
              <OffboardBody
                o={o}
                userId={userId}
                name={name}
                spaceName={space.name}
                layout="desktop"
                controls={
                  <Box direction="Column" gap="400">
                    <Box alignItems="Center" gap="300">
                      <Box grow="Yes" direction="Column">
                        <Text size="T300" id="offboard-block">
                          {t('Offboarding.block')}
                        </Text>
                        <span className={css.note}>{t('Offboarding.block_note')}</span>
                      </Box>
                      <Switch
                        variant="Primary"
                        value={o.block}
                        onChange={o.setBlock}
                        aria-labelledby="offboard-block"
                      />
                    </Box>
                    <Box as="label" direction="Column" gap="100">
                      <Text size="L400">{t('Offboarding.reason')}</Text>
                      <Input
                        size="400"
                        variant="Background"
                        radii="300"
                        maxLength={MAX_REASON}
                        value={o.reason}
                        onChange={(event) => o.setReason(event.currentTarget.value)}
                      />
                      <span className={css.note}>{t('Offboarding.reason_note', { name })}</span>
                    </Box>
                  </Box>
                }
              />
            </div>
            {o.phase !== 'loading' && (
              <div className={css.dialogActions}>
                {o.phase === 'review' && (
                  <>
                    <Button size="400" variant="Primary" fill="None" radii="300" onClick={close}>
                      <Text size="B400">{t('Offboarding.cancel')}</Text>
                    </Button>
                    {o.targets.length > 0 && (
                      <Button
                        size="400"
                        variant="Critical"
                        radii="300"
                        disabled={o.chosen.length === 0}
                        onClick={o.start}
                      >
                        <Text size="B400">
                          {o.chosen.length === 0
                            ? t('Offboarding.nothing_selected')
                            : t(o.block ? 'Offboarding.block_from' : 'Offboarding.remove_from', {
                                places: counted(o.chosen),
                              })}
                        </Text>
                      </Button>
                    )}
                  </>
                )}
                {o.phase === 'running' && (
                  <Button
                    size="400"
                    variant="Primary"
                    fill="None"
                    radii="300"
                    disabled={o.stopping}
                    onClick={o.stop}
                  >
                    <Text size="B400">{t('Offboarding.stop')}</Text>
                  </Button>
                )}
                {o.phase === 'result' && (
                  <>
                    <Button
                      size="400"
                      variant="Primary"
                      fill={left > 0 ? 'None' : 'Solid'}
                      radii="300"
                      onClick={close}
                    >
                      <Text size="B400">{t('Offboarding.done')}</Text>
                    </Button>
                    {left > 0 && (
                      <Button size="400" variant="Critical" radii="300" onClick={o.start}>
                        <Text size="B400">
                          {t(failed ? 'Offboarding.retry' : 'Offboarding.continue', {
                            count: left,
                          })}
                        </Text>
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

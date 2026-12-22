import React, { useCallback, useEffect, useState } from 'react';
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
import { Icons } from '../../icons';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { BottomSheet } from '../../pages/client/phone/chrome';
import { RiseIn } from '../../styles/Motion.css';
import { stopPropagation } from '../../utils/keyboard';
import { remindMessageAtom } from './reminderAtoms';
import { RemindPicker } from './RemindPicker';
import { useReminder } from './useReminders';

/** When to be reminded of a message: a sheet on the phone, a dialog on the desktop. */
export function RemindDialog() {
  const { t } = useTranslation();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const [target, setTarget] = useAtom(remindMessageAtom);
  // Keeps the choices while the sheet slides out.
  const [shown, setShown] = useState(target);
  const close = useCallback(() => setTarget(undefined), [setTarget]);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);

  const known = target ?? shown;
  const reminder = useReminder(known?.room_id ?? '', known?.event_id ?? '');
  // The title it opened with stays while it closes on a new reminder.
  const [title, setTitle] = useState('Reminders.action');
  useEffect(() => {
    if (!target) return;
    if (!reminder) setTitle('Reminders.action');
    else setTitle(reminder.due_ts <= Date.now() ? 'Reminders.postpone_title' : 'Reminders.change');
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (phone) {
    return (
      <BottomSheet open={!!target} onClose={close} title={t(title)}>
        {known && <RemindPicker key={known.event_id} target={known} touch onDone={close} />}
      </BottomSheet>
    );
  }
  if (!target) return null;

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
            aria-label={t(title)}
            style={{ width: `min(${toRem(380)}, calc(100vw - 2rem))` }}
          >
            <Header
              style={{ padding: `0 ${config.space.S200} 0 ${config.space.S400}` }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text as="h2" size="H4">
                  {t(title)}
                </Text>
              </Box>
              <IconButton size="300" radii="300" aria-label={t('Room.saved.close')} onClick={close}>
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <RemindPicker target={target} onDone={close} />
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

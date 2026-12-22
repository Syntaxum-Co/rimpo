import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { BottomSheet, SwitchRow, TextField } from '../../pages/client/phone/chrome';
import { sheetActionButton } from '../../pages/client/phone/chrome/chrome.css';
import { criticalButton } from '../../pages/client/phone/chrome/forms.css';
import { OffboardBody } from './OffboardBody';
import { MAX_REASON } from './limits';
import { useOffboarding } from './useOffboarding';
import { usePlaceText } from './usePlaceText';
import * as css from './offboarding.css';

type OffboardSheetProps = {
  space: Room;
  userId: string;
  name: string;
  onClose: () => void;
};

/** Phone: remove a person from a space and the chosen rooms in it. */
export function OffboardSheet({ space, userId, name, onClose }: OffboardSheetProps) {
  const { t } = useTranslation();
  const o = useOffboarding(space.roomId, userId);
  const { counted } = usePlaceText(o);
  const [open, setOpen] = useState(true);
  const left = o.steps.length - o.done.length;
  const failed = o.steps.some(({ id }) => o.states.get(id)?.state === 'failed');

  // Back, a drag or a tap outside always closes a sheet. While it runs that also stops it, and
  // the sheet returns with what was done.
  const close = () => {
    if (o.phase === 'running') {
      o.stop();
      setOpen(false);
    } else onClose();
  };
  useEffect(() => {
    if (o.phase === 'result') setOpen(true);
  }, [o.phase]);

  return (
    <BottomSheet open={open} onClose={close} title={t('Offboarding.title', { name })}>
      <OffboardBody
        o={o}
        userId={userId}
        name={name}
        spaceName={space.name}
        layout="phone"
        controls={
          <div className={css.sheetFields}>
            <SwitchRow
              title={t('Offboarding.block')}
              subtitle={t('Offboarding.block_note')}
              checked={o.block}
              onChange={o.setBlock}
            />
            <TextField
              label={t('Offboarding.reason')}
              helper={t('Offboarding.reason_note', { name })}
              value={o.reason}
              maxLength={MAX_REASON}
              onChange={o.setReason}
            />
          </div>
        }
      />
      {o.phase !== 'loading' && (
        <div className={css.sheetActions}>
          {o.phase === 'running' ? (
            <button
              type="button"
              className={sheetActionButton}
              aria-disabled={o.stopping || undefined}
              onClick={o.stop}
            >
              {t('Offboarding.stop')}
            </button>
          ) : (
            <button type="button" className={sheetActionButton} onClick={close}>
              {o.phase === 'result' ? t('Offboarding.done') : t('Offboarding.cancel')}
            </button>
          )}
          {o.phase === 'review' && o.targets.length > 0 && (
            <button
              type="button"
              className={classNames(criticalButton, css.sheetAction)}
              disabled={o.chosen.length === 0}
              onClick={o.start}
            >
              {o.chosen.length === 0
                ? t('Offboarding.nothing_selected')
                : t(o.block ? 'Offboarding.block_from' : 'Offboarding.remove_from', {
                    places: counted(o.chosen),
                  })}
            </button>
          )}
          {o.phase === 'result' && left > 0 && (
            <button type="button" className={criticalButton} onClick={o.start}>
              {t(failed ? 'Offboarding.retry' : 'Offboarding.continue', { count: left })}
            </button>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

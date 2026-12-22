import React, { useCallback, useEffect, useState } from 'react';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { forwardMessageAtom } from '../../../../features/room/forward/forwardMessageAtom';
import { ForwardPicker } from '../../../../features/room/forward/ForwardPicker';
import { BottomSheet } from '../chrome';

/** Phones: where a message is forwarded to. */
export function ForwardSheet() {
  const { t } = useTranslation();
  const [message, setMessage] = useAtom(forwardMessageAtom);
  // Keeps the list while the sheet slides out.
  const [shown, setShown] = useState(message);
  const close = useCallback(() => setMessage(undefined), [setMessage]);
  useEffect(() => {
    if (message) setShown(message);
  }, [message]);
  // Leaving the room takes the sheet with it.
  useEffect(() => close, [close]);

  return (
    <BottomSheet open={!!message} onClose={close} title={t('Room.forward.title')}>
      {shown && (
        <ForwardPicker
          key={shown.mEvent.getId()}
          room={shown.room}
          mEvent={shown.mEvent}
          onDone={close}
        />
      )}
    </BottomSheet>
  );
}

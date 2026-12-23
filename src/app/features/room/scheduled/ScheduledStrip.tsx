import React, { useEffect } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { formatWhen } from '../../../components/date-time-choice';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { messagePreviewText } from '../../../utils/previewText';
import type { WrittenText } from '../composer/editorText';
import * as css from '../composer/ComposerPanel.css';
import { forgetStopped, refreshOldScheduled } from './scheduler';
import { writtenText } from './scheduledText';
import { useScheduledMessages, useStoppedMessages } from './useScheduledMessages';

type ScheduledStripProps = {
  room: Room;
  threadRootId?: string;
  onOpen: () => void;
  onPutBack: (text: WrittenText) => void;
};

/** Over the message field: what waits to be sent from here, and texts that were not sent. */
export function ScheduledStrip({ room, threadRootId, onOpen, onPutBack }: ScheduledStripProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const store = useStore();
  const { roomId } = room;
  useEffect(() => refreshOldScheduled(mx, store), [mx, store, roomId]);
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const scheduled = useScheduledMessages(roomId, threadRootId);
  const stopped = useStoppedMessages(roomId, threadRootId);

  return (
    <>
      {stopped.map((text) => (
        <div key={text.id} role="alert" className={classNames(css.Strip, css.StoppedStrip)}>
          <span className={css.StoppedText}>
            {t(
              text.reason === 'encrypted'
                ? 'Room.schedule.stopped_encrypted'
                : 'Room.schedule.stopped_change'
            )}
            <span className={css.StoppedQuote}>{messagePreviewText(text.content)}</span>
          </span>
          <button type="button" className={css.Quiet} onClick={() => forgetStopped(store, text.id)}>
            {t('Room.schedule.discard')}
          </button>
          <button
            type="button"
            className={css.Quiet}
            onClick={() => {
              onPutBack(writtenText(text.content));
              forgetStopped(store, text.id);
            }}
          >
            {t('Room.schedule.put_back')}
          </button>
        </div>
      ))}
      {scheduled.length > 0 && (
        <button type="button" className={css.Strip} onClick={onOpen}>
          <Icon size="100" src={Icons.Schedule} />
          <span className={css.StripText}>
            {t('Room.schedule.count', { count: scheduled.length })}
          </span>
          <span className={css.StripTime}>
            {formatWhen(scheduled[0].sendAt, i18n.language, hour24Clock)}
          </span>
        </button>
      )}
    </>
  );
}

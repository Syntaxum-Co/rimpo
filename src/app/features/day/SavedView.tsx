import React from 'react';
import classNames from 'classnames';
import { Avatar, Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import type { Room } from 'matrix-js-sdk';
import { Icons } from '../../icons';
import { UserAvatar } from '../../components/user-avatar';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { SkeletonRows } from '../../pages/client/phone/chrome';
import { haptic } from '../../plugins/android/ui';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import { useMessageRow } from '../room/useMessageRow';
import type { SavedMessage } from '../room/saved/savedMessageList';
import { useSavedMessages } from '../room/saved/useSavedMessages';
import { cleanTitle } from '../tasks/taskContent';
import { useDayLayers, useDayToast } from './layerState';
import { changedWords } from './dayWords';
import { usePlaceName } from './TaskRow';
import * as css from './Day.css';

function SavedWords({ room, item }: { room: Room; item: SavedMessage }) {
  const { t, i18n } = useTranslation();
  const { navigateRoom } = useRoomNavigate();
  const { open } = useDayLayers();
  const place = usePlaceName();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const message = useMessageRow(room, item.event_id);
  if (!message) return <SkeletonRows count={1} avatar="person" />;
  return (
    <>
      <Avatar size="300" radii="Pill" aria-hidden>
        <UserAvatar userId={message.senderId} src={message.avatarUrl} alt={message.sender} />
      </Avatar>
      <div className={css.SavedBody}>
        <p className={css.SavedHead}>
          <span className={css.SavedSender}>{message.sender}</span> {place(room)}
          {message.ts !== undefined &&
            ` · ${changedWords(t, i18n.language, message.ts, Date.now(), (ts) =>
              formatTime(ts, i18n.language, hour24Clock)
            )}`}
        </p>
        <p className={css.SavedText} dir="auto">
          {message.text}
        </p>
        {message.available && (
          <div className={css.SavedActions}>
            <button
              type="button"
              className={classNames(css.Button, css.ButtonPlain, css.ButtonSmall, css.SavedAction)}
              onClick={() => navigateRoom(item.room_id, item.event_id)}
            >
              {t('Day.open_in_conversation')}
            </button>
            <button
              type="button"
              className={classNames(css.Button, css.ButtonPlain, css.ButtonSmall, css.SavedAction)}
              onClick={() => open({ kind: 'new_task', text: cleanTitle(message.text) })}
            >
              {t('Tasks.create')}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** Messages the person saved for later, newest first. */
export function SavedView() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const toast = useDayToast();
  const { items, setSaved } = useSavedMessages();

  const remove = (item: SavedMessage) => {
    haptic('tick');
    const failed = () => toast(t('Room.saved.failed'));
    setSaved(item, false)
      .then(() =>
        toast(t('Day.saved.removed'), () => {
          setSaved(item, true).catch(failed);
        })
      )
      .catch(failed);
  };

  return (
    <div className={css.ListArea} data-day-saved>
      <div className={css.ListWidth}>
        {items.length === 0 && (
          <p className={css.Nothing} data-empty-state>
            <strong className={css.NothingTitle}>{t('Room.saved.empty_title')}</strong>
            {t('Room.saved.empty_text')}
          </p>
        )}
        <ul className={css.Rows}>
          {items.map((item) => {
            const room = mx.getRoom(item.room_id);
            return (
              <li key={item.event_id} className={css.Saved}>
                {room ? (
                  <SavedWords room={room} item={item} />
                ) : (
                  <div className={css.SavedBody}>
                    <span className={css.SavedSender}>{t('Room.saved.unavailable')}</span>
                    <p className={css.SavedText}>{t('Room.saved.unavailable_text')}</p>
                  </div>
                )}
                <button
                  type="button"
                  className={css.IconButton}
                  aria-label={t('Room.saved.remove')}
                  title={t('Room.saved.remove')}
                  onClick={() => remove(item)}
                >
                  <Icon size="200" src={Icons.Bookmark} filled />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

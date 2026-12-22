import React, { useState } from 'react';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { mDirectAtom } from '../../../../state/mDirectList';
import { UserAvatar } from '../../../../components/user-avatar';
import { nameInitials } from '../../../../utils/common';
import { haptic } from '../../../../plugins/android/ui';
import { useSavedMessages } from '../../../../features/room/saved/useSavedMessages';
import { useMessageRow } from '../../../../features/room/useMessageRow';
import { EmptyState, ListRow, Notice, SkeletonRows, TopAppBar } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { actionList, actionListItem, actionListRow, iconButton } from '../chrome/chrome.css';
import { formatConversationTime } from '../data/conversations';
import { useMinuteNow } from '../hooks/useMinuteNow';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { getHomePath } from '../../../pathUtils';
import * as css from './room.css';

function SavedRow({ room, eventId, onOpen }: { room: Room; eventId: string; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const now = useMinuteNow();
  const message = useMessageRow(room, eventId);
  if (!message) return <SkeletonRows count={1} avatar="person" />;
  return (
    <ListRow
      leading={
        <PhoneAvatar size={36} shape="circle">
          <UserAvatar
            userId={message.senderId}
            src={message.avatarUrl}
            renderFallback={() => nameInitials(message.sender)}
          />
        </PhoneAvatar>
      }
      title={
        <>
          {message.sender}
          <span className={css.savedRoom}>
            {!direct && ` #${room.name}`}
            {message.ts !== undefined &&
              ` · ${formatConversationTime(
                message.ts,
                now,
                i18n.language,
                t('Room.timeline.yesterday')
              )}`}
          </span>
        </>
      }
      subtitle={message.text}
      onClick={message.available ? onOpen : undefined}
    />
  );
}

/** Messages saved for later, on their own screen. */
export function SavedScreen() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const back = usePhoneBack(getHomePath());
  const { navigateRoom } = useRoomNavigate();
  const { items, setSaved } = useSavedMessages();
  const [failed, setFailed] = useState(false);

  return (
    <div className={css.screen}>
      <TopAppBar onBack={back} title={t('Room.saved.title')} />
      <div className={css.savedList}>
        {failed && <Notice>{t('Room.saved.failed')}</Notice>}
        {items.length === 0 ? (
          <EmptyState
            icon={Icons.Bookmark}
            title={t('Room.saved.empty_title')}
            text={t('Room.saved.empty_text')}
          />
        ) : (
          <ul className={actionList}>
            {items.map((item) => {
              const room = mx.getRoom(item.room_id);
              return (
                <li key={item.event_id} className={actionListItem}>
                  <div className={actionListRow}>
                    {room ? (
                      <SavedRow
                        room={room}
                        eventId={item.event_id}
                        onOpen={() => navigateRoom(item.room_id, item.event_id)}
                      />
                    ) : (
                      <ListRow
                        title={t('Room.saved.unavailable')}
                        subtitle={t('Room.saved.unavailable_text')}
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={t('Room.saved.remove')}
                    onClick={() => {
                      haptic('tick');
                      setFailed(false);
                      setSaved(item, false).catch(() => setFailed(true));
                    }}
                  >
                    <Icon src={Icons.Bookmark} size="200" filled />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

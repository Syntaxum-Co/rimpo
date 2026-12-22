import React, { useState } from 'react';
import {
  Avatar,
  Box,
  Icon,
  IconButton,
  Scroll,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
} from 'folds';
import { useAtomValue } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { mDirectAtom } from '../../../state/mDirectList';
import { Page, PageHeader } from '../../../components/page';
import { Time } from '../../../components/message';
import { UserAvatar } from '../../../components/user-avatar';
import { ContainerColor } from '../../../styles/ContainerColor.css';
import { SavedMessage } from './savedMessages';
import { useSavedMessages } from './useSavedMessages';
import { useSavedMessage } from './useSavedMessage';
import * as css from './SavedMessages.css';

type SavedRowProps = {
  room: Room;
  eventId: string;
  onOpen: () => void;
};
function SavedRow({ room, eventId, onOpen }: SavedRowProps) {
  const { t } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [dateFormatString] = useSetting(settingsAtom, 'dateFormatString');
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const message = useSavedMessage(room, eventId);

  if (!message) {
    return (
      <div className={css.Row}>
        <Spinner size="200" variant="Secondary" />
      </div>
    );
  }
  return (
    <button
      type="button"
      className={css.Row}
      disabled={!message.available}
      aria-label={
        message.available ? t('Room.saved.open', { name: message.sender }) : message.sender
      }
      onClick={onOpen}
    >
      <Avatar size="300" radii="Pill">
        <UserAvatar userId={message.senderId} src={message.avatarUrl} alt={message.sender} />
      </Avatar>
      <span className={css.RowContent}>
        <span className={css.RowContext}>{direct ? room.name : `#${room.name}`}</span>
        <span className={css.RowHead}>
          <strong className={css.RowSender}>{message.sender}</strong>
          {message.ts !== undefined && (
            <Time ts={message.ts} hour24Clock={hour24Clock} dateFormatString={dateFormatString} />
          )}
        </span>
        <span className={css.RowText}>{message.text}</span>
      </span>
    </button>
  );
}

/** Desktop: every message saved for later, newest first. */
export function SavedMessages() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { navigateRoom } = useRoomNavigate();
  const { items, setSaved } = useSavedMessages();
  const [failed, setFailed] = useState(false);

  const remove = (item: SavedMessage) => {
    setFailed(false);
    setSaved(item, false).catch(() => setFailed(true));
  };

  return (
    <Page>
      <PageHeader className={ContainerColor({ variant: 'Surface' })}>
        <Box grow="Yes" alignItems="Center" gap="200">
          <Icon size="300" src={Icons.Bookmark} />
          <Text as="h1" size="H4" truncate>
            {t('Room.saved.title')}
          </Text>
          {items.length > 0 && <span className={css.Count}>{items.length}</span>}
        </Box>
      </PageHeader>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <div className={css.List}>
            {failed && (
              <Text role="alert" size="T300" className={css.Failed}>
                {t('Room.saved.failed')}
              </Text>
            )}
            {items.length === 0 && (
              <div className={css.Empty}>
                <Text as="h2" size="H5">
                  {t('Room.saved.empty_title')}
                </Text>
                <Text size="T300" priority="300">
                  {t('Room.saved.empty_text')}
                </Text>
              </div>
            )}
            {items.map((item) => {
              const room = mx.getRoom(item.room_id);
              return (
                <div key={item.event_id} className={css.Item}>
                  {room ? (
                    <SavedRow
                      room={room}
                      eventId={item.event_id}
                      onOpen={() => navigateRoom(item.room_id, item.event_id)}
                    />
                  ) : (
                    <div className={css.Row}>
                      <span className={css.RowContent}>
                        <strong className={css.RowSender}>{t('Room.saved.unavailable')}</strong>
                        <span className={css.RowText}>{t('Room.saved.unavailable_text')}</span>
                      </span>
                    </div>
                  )}
                  <TooltipProvider
                    position="Top"
                    align="End"
                    offset={4}
                    tooltip={
                      <Tooltip>
                        <Text size="T300">{t('Room.saved.remove')}</Text>
                      </Tooltip>
                    }
                  >
                    {(triggerRef) => (
                      <IconButton
                        ref={triggerRef}
                        className={css.Remove}
                        variant="Surface"
                        size="300"
                        radii="300"
                        aria-label={t('Room.saved.remove')}
                        onClick={() => remove(item)}
                      >
                        <Icon size="100" src={Icons.Bookmark} filled />
                      </IconButton>
                    )}
                  </TooltipProvider>
                </div>
              );
            })}
          </div>
        </Scroll>
      </Box>
    </Page>
  );
}

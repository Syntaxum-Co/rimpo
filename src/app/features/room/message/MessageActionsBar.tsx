import React, { Dispatch, MouseEventHandler, SetStateAction, forwardRef, useState } from 'react';
import {
  Box,
  Icon,
  IconButton,
  IconSrc,
  Line,
  Menu,
  MenuItem,
  PopOut,
  RectCords,
  Text,
  Tooltip,
  TooltipProvider,
  color,
} from 'folds';
import classNames from 'classnames';
import FocusTrap from 'focus-trap-react';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { Relations } from 'matrix-js-sdk/lib/models/relations';
import { Icons } from '../../../icons';
import { useIsNotes } from '../../notes/useNotes';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomPinnedEvents } from '../../../hooks/useRoomPinnedEvents';
import { EmojiBoard } from '../../../components/emoji-board';
import { canEditEvent } from '../../../utils/room';
import { copyToClipboard } from '../../../utils/dom';
import { stopPropagation } from '../../../utils/keyboard';
import { FadeIn, RiseIn } from '../../../styles/Motion.css';
import { forwardMessageAtom } from '../forward/forwardMessageAtom';
import { remindMessageAtom } from '../../reminders/reminderAtoms';
import { useReminder } from '../../reminders/useReminders';
import { taskEditorAtom } from '../../tasks/taskEditorAtom';
import { useFindTasks } from '../../agents/reading/ReadingEntries';
import { useSaveMessage } from '../saved/useSaveMessage';
import {
  getEventFacts,
  getMessageActionLabels,
  getMessageActions,
  getMessageText,
  MESSAGE_ACTION_ICONS,
  MessageAction,
} from './messageActions';
import { useDownloadMessage } from './messageFile';
import {
  MessageAllReactionItem,
  MessageCopyAddressItem,
  MessageCopyLinkItem,
  MessageDeleteItem,
  MessagePinItem,
  MessageQuickReactions,
  MessageReadReceiptItem,
  MessageReportItem,
  MessageSourceCodeItem,
} from './MessageMenuItems';
import * as css from './styles.css';

/** The actions the hover bar shows, in the menu's order; the menu has them all. */
const BAR_ACTIONS: MessageAction[] = ['react', 'reply', 'reply_thread', 'save', 'edit'];

type BarButtonProps = {
  icon: IconSrc;
  label: string;
  eventId?: string;
  active?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
};
const BarButton = forwardRef<HTMLButtonElement, BarButtonProps>(
  ({ icon, label, eventId, active, onClick }, ref) => (
    <TooltipProvider
      position="Top"
      offset={4}
      delay={400}
      tooltip={
        <Tooltip>
          <Text size="T300">{label}</Text>
        </Tooltip>
      }
    >
      {(triggerRef) => (
        <IconButton
          ref={(element: HTMLButtonElement | null) => {
            triggerRef(element);
            if (typeof ref === 'function') ref(element);
          }}
          aria-label={label}
          aria-pressed={active}
          data-event-id={eventId}
          onClick={onClick}
          variant="Surface"
          size="300"
          radii="300"
        >
          <Icon src={icon} size="100" filled={active} />
        </IconButton>
      )}
    </TooltipProvider>
  )
);

type MessageActionsBarProps = {
  room: Room;
  mEvent: MatrixEvent;
  imagePackRooms?: Room[];
  relations?: Relations;
  canSendReaction?: boolean;
  canPinEvent?: boolean;
  canDelete?: boolean;
  hideReadReceipts?: boolean;
  showDeveloperTools?: boolean;
  onReplyClick: (
    ev: Parameters<MouseEventHandler<HTMLButtonElement>>[0],
    startThread?: boolean
  ) => void;
  onReactionToggle: (targetEventId: string, key: string, shortcode?: string) => void;
  onEditId?: (eventId?: string) => void;
  /** The link that the menu was opened on. */
  linkAddress?: string;
  menuAnchor?: RectCords;
  setMenuAnchor: Dispatch<SetStateAction<RectCords | undefined>>;
  emojiBoardAnchor?: RectCords;
  setEmojiBoardAnchor: Dispatch<SetStateAction<RectCords | undefined>>;
};

/** Desktop: the toolbar on a hovered message, and the menu with every action. */
export function MessageActionsBar({
  room,
  mEvent,
  imagePackRooms,
  relations,
  canSendReaction,
  canPinEvent,
  canDelete,
  hideReadReceipts,
  showDeveloperTools,
  onReplyClick,
  onReactionToggle,
  onEditId,
  linkAddress,
  menuAnchor,
  setMenuAnchor,
  emojiBoardAnchor,
  setEmojiBoardAnchor,
}: MessageActionsBarProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const notes = useIsNotes(room.roomId);
  const eventId = mEvent.getId() ?? '';
  const pinned = useRoomPinnedEvents(room).includes(eventId);
  const { saved, toggleSaved, error: saveError } = useSaveMessage(room.roomId, eventId);
  const { download, error: downloadError } = useDownloadMessage(mEvent);
  const error = saveError ?? downloadError;
  const forward = useSetAtom(forwardMessageAtom);
  const reminder = !!useReminder(room.roomId, eventId);
  const remind = useSetAtom(remindMessageAtom);
  const makeTask = useSetAtom(taskEditorAtom);
  const findTasks = useFindTasks(room, mEvent, getMessageText(room, mEvent));
  const [copied, setCopied] = useState(false);
  const labels = getMessageActionLabels(t, { saved, pinned, reminder });
  const actions = getMessageActions({
    ...getEventFacts(room, mEvent, mx.getSafeUserId()),
    canReact: !!canSendReaction,
    canPin: !!canPinEvent,
    canEdit: !!onEditId && canEditEvent(mx, mEvent),
    canDelete: !!canDelete,
    hasTranscript: !!findTasks,
  });

  const closeMenu = () => setMenuAnchor(undefined);
  /** The whole bar: what it opens hangs from its edge, not from one button. */
  const barRect = (target: HTMLElement) =>
    (target.closest(`.${css.MessageOptionsBar.split(' ')[0]}`) ?? target).getBoundingClientRect();

  const handlers: Record<
    Exclude<MessageAction, 'pin' | 'delete' | 'report'>,
    MouseEventHandler<HTMLButtonElement>
  > = {
    react: (evt) => {
      const rect = menuAnchor ?? barRect(evt.currentTarget);
      if (!menuAnchor) {
        setEmojiBoardAnchor(rect);
        return;
      }
      closeMenu();
      // The menu's focus trap gives focus back as it closes; the board opens after that.
      setTimeout(() => setEmojiBoardAnchor(rect), 100);
    },
    reply: (evt) => onReplyClick(evt),
    reply_thread: (evt) => onReplyClick(evt, true),
    copy_text: () => {
      copyToClipboard(getMessageText(room, mEvent) ?? '');
      setCopied(true);
    },
    download: () => download(),
    forward: () => forward({ room, mEvent }),
    save: () => toggleSaved(),
    remind: () => remind({ room_id: room.roomId, event_id: eventId }),
    task: () => makeTask({ room, source: mEvent }),
    find_tasks: () => findTasks?.(),
    edit: () => onEditId?.(mEvent.getId()),
  };

  const renderItem = (action: MessageAction) => {
    if (action === 'pin') {
      return <MessagePinItem key={action} room={room} mEvent={mEvent} onClose={closeMenu} />;
    }
    if (action === 'delete') {
      return <MessageDeleteItem key={action} room={room} mEvent={mEvent} onClose={closeMenu} />;
    }
    if (action === 'report') {
      return <MessageReportItem key={action} room={room} mEvent={mEvent} onClose={closeMenu} />;
    }
    return (
      <MenuItem
        key={action}
        size="300"
        radii="300"
        after={
          <Icon size="100" src={MESSAGE_ACTION_ICONS[action]} filled={action === 'save' && saved} />
        }
        data-event-id={eventId}
        onClick={(evt: React.MouseEvent<HTMLButtonElement>) => {
          handlers[action](evt);
          if (action !== 'react') closeMenu();
        }}
      >
        <Text className={css.MessageMenuItemText} as="span" size="T300" truncate>
          {labels[action]}
        </Text>
      </MenuItem>
    );
  };

  const critical: MessageAction[] = actions.filter(
    (action) => action === 'delete' || action === 'report'
  );

  return (
    <div className={classNames(css.MessageOptionsBase, FadeIn)}>
      <Menu className={css.MessageOptionsBar} variant="Surface">
        <Box gap="100" alignItems="Center">
          {error && (
            <Text size="T200" role="alert" style={{ color: color.Critical.Main }}>
              {error}
            </Text>
          )}
          {actions
            .filter((action) => BAR_ACTIONS.includes(action))
            .map((action) => {
              const button = (
                <BarButton
                  key={action}
                  icon={MESSAGE_ACTION_ICONS[action]}
                  label={labels[action]}
                  eventId={eventId}
                  active={
                    (action === 'react' && !!emojiBoardAnchor) || (action === 'save' && saved)
                  }
                  onClick={handlers[action as keyof typeof handlers]}
                />
              );
              if (action !== 'react') return button;
              return (
                <PopOut
                  key={action}
                  position="Bottom"
                  align={emojiBoardAnchor?.width === 0 ? 'Start' : 'End'}
                  offset={emojiBoardAnchor?.width === 0 ? 0 : undefined}
                  anchor={emojiBoardAnchor}
                  content={
                    <EmojiBoard
                      imagePackRooms={imagePackRooms ?? []}
                      returnFocusOnDeactivate={false}
                      allowTextCustomEmoji
                      onEmojiSelect={(key) => {
                        onReactionToggle(eventId, key);
                        setEmojiBoardAnchor(undefined);
                      }}
                      onCustomEmojiSelect={(mxc, shortcode) => {
                        onReactionToggle(eventId, mxc, shortcode);
                        setEmojiBoardAnchor(undefined);
                      }}
                      requestClose={() => setEmojiBoardAnchor(undefined)}
                    />
                  }
                >
                  {button}
                </PopOut>
              );
            })}
          <PopOut
            anchor={menuAnchor}
            position="Bottom"
            align={menuAnchor?.width === 0 ? 'Start' : 'End'}
            offset={menuAnchor?.width === 0 ? 0 : undefined}
            content={
              <FocusTrap
                focusTrapOptions={{
                  initialFocus: false,
                  onDeactivate: closeMenu,
                  clickOutsideDeactivates: true,
                  isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
                  isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
                  escapeDeactivates: stopPropagation,
                }}
              >
                <Menu className={classNames(css.MessageMenu, RiseIn)}>
                  {actions.includes('react') && (
                    <MessageQuickReactions
                      onReaction={(key, shortcode) => {
                        onReactionToggle(eventId, key, shortcode);
                        closeMenu();
                      }}
                    />
                  )}
                  <Box direction="Column" className={css.MessageMenuGroup}>
                    {actions.filter((action) => !critical.includes(action)).map(renderItem)}
                  </Box>
                  <Line size="300" />
                  <Box direction="Column" className={css.MessageMenuGroup}>
                    {relations && (
                      <MessageAllReactionItem
                        room={room}
                        relations={relations}
                        onClose={closeMenu}
                      />
                    )}
                    {!hideReadReceipts && !notes && (
                      <MessageReadReceiptItem room={room} eventId={eventId} onClose={closeMenu} />
                    )}
                    {linkAddress && (
                      <MessageCopyAddressItem address={linkAddress} onClose={closeMenu} />
                    )}
                    <MessageCopyLinkItem room={room} mEvent={mEvent} onClose={closeMenu} />
                    {showDeveloperTools && (
                      <MessageSourceCodeItem room={room} mEvent={mEvent} onClose={closeMenu} />
                    )}
                  </Box>
                  {critical.length > 0 && (
                    <>
                      <Line size="300" />
                      <Box direction="Column" className={css.MessageMenuGroup}>
                        {critical.map(renderItem)}
                      </Box>
                    </>
                  )}
                </Menu>
              </FocusTrap>
            }
          >
            <BarButton
              icon={Icons.HorizontalDots}
              label={t('Room.action.more')}
              active={!!menuAnchor}
              onClick={(evt) => setMenuAnchor(barRect(evt.currentTarget))}
            />
          </PopOut>
        </Box>
      </Menu>
      <span className={css.SrOnly} role="status">
        {copied ? t('Timeline.code.copied') : ''}
      </span>
    </div>
  );
}

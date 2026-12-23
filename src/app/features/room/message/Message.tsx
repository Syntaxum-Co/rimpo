import {
  Avatar,
  Badge,
  Box,
  Icon,
  IconButton,
  Line,
  Menu,
  PopOut,
  RectCords,
  Text,
  as,
} from 'folds';
import React, { MouseEventHandler, ReactNode, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { useTranslation } from 'react-i18next';
import { useHover, useFocusWithin } from 'react-aria';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { Relations } from 'matrix-js-sdk/lib/models/relations';
import classNames from 'classnames';
import { Icons } from '../../../icons';
import {
  AvatarBase,
  BubbleLayout,
  CompactLayout,
  MessageBase,
  ModernLayout,
  Time,
  Username,
  UsernameBold,
} from '../../../components/message';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../utils/matrix';
import { MessageLayout, MessageSpacing } from '../../../state/settings';
import { useIsNotes } from '../../notes/useNotes';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { StatusEmoji } from '../../status/PersonStatus';
import * as css from './styles.css';
import { MessageEditor } from './MessageEditor';
import { UserAvatar } from '../../../components/user-avatar';
import { stopPropagation } from '../../../utils/keyboard';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { MemberPowerTag } from '../../../../types/matrix/room';
import { PowerIcon } from '../../../components/power';
import colorMXID from '../../../../util/colorMXID';
import { getPowerTagIconSrc } from '../../../hooks/useMemberPowerTag';
import { useLongPress } from '../../../hooks/useLongPress';
import { isPendingStatus, useEventStatus } from '../../../hooks/useEventStatus';
import { SendStatus } from './SendStatus';
import { isJustSent } from './freshEvent';
import { MessageReminder } from '../../reminders/MessageReminder';
import { isDesktopApp } from '../../../plugins/desktopApp';
import { MessageActionsBar } from './MessageActionsBar';
import {
  MessageCopyLinkItem,
  MessageDeleteItem,
  MessageReadReceiptItem,
  MessageReportItem,
  MessageSourceCodeItem,
} from './MessageMenuItems';
import { FadeIn, RiseIn } from '../../../styles/Motion.css';

export type MessageProps = {
  room: Room;
  mEvent: MatrixEvent;
  collapse: boolean;
  highlight: boolean;
  edit?: boolean;
  canDelete?: boolean;
  canSendReaction?: boolean;
  canPinEvent?: boolean;
  imagePackRooms?: Room[];
  relations?: Relations;
  messageLayout: MessageLayout;
  messageSpacing: MessageSpacing;
  onUserClick: MouseEventHandler<HTMLButtonElement>;
  onUsernameClick: MouseEventHandler<HTMLButtonElement>;
  onReplyClick: (
    ev: Parameters<MouseEventHandler<HTMLButtonElement>>[0],
    startThread?: boolean
  ) => void;
  onEditId?: (eventId?: string) => void;
  onReactionToggle: (targetEventId: string, key: string, shortcode?: string) => void;
  reply?: ReactNode;
  reactions?: ReactNode;
  hideReadReceipts?: boolean;
  showDeveloperTools?: boolean;
  memberPowerTag?: MemberPowerTag;
  accessibleTagColors?: Map<string, string>;
  legacyUsernameColor?: boolean;
  hour24Clock: boolean;
  dateFormatString: string;
  /**
   * Phones: long-press (or the context menu) opens the actions sheet instead of the hover
   * toolbar and the menu, which are not rendered.
   */
  onPhoneActions?: (eventId: string) => void;
  /** Phones: the actions sheet is open for this message. */
  phoneSelected?: boolean;
  /** Provider and model line shown when this message is an agent's answer. */
  agentLabel?: string;
  /** Reply summary shown under a thread root in the main timeline. */
  threadSummary?: ReactNode;
};
export const Message = as<'div', MessageProps>(
  (
    {
      className,
      room,
      mEvent,
      collapse,
      highlight,
      edit,
      canDelete,
      canSendReaction,
      canPinEvent,
      imagePackRooms,
      relations,
      messageLayout,
      messageSpacing,
      onUserClick,
      onUsernameClick,
      onReplyClick,
      onReactionToggle,
      onEditId,
      reply,
      reactions,
      hideReadReceipts,
      showDeveloperTools,
      memberPowerTag,
      accessibleTagColors,
      legacyUsernameColor,
      hour24Clock,
      dateFormatString,
      onPhoneActions,
      phoneSelected,
      agentLabel,
      threadSummary,
      children,
      ...props
    },
    ref
  ) => {
    const { t } = useTranslation();
    const mx = useMatrixClient();
    const useAuthentication = useMediaAuthentication();
    const senderId = mEvent.getSender() ?? '';
    const phone = !!onPhoneActions;
    const longPress = useLongPress<HTMLDivElement>(
      onPhoneActions && !edit
        ? () => {
            // Read at press time: a local echo gets its server ID after it was rendered.
            const id = mEvent.getId();
            if (id) onPhoneActions(id);
          }
        : undefined
    );
    const compactLayout = messageLayout === MessageLayout.Compact;
    // Decided once: the row must not lose its entrance when the server confirms the message.
    const [justSent] = useState(() => isJustSent(mEvent));
    const sendStatus = useEventStatus(mEvent);

    const [hover, setHover] = useState(false);
    const { hoverProps } = useHover({ onHoverChange: setHover });
    const { focusWithinProps } = useFocusWithin({ onFocusWithinChange: setHover });
    const [menuAnchor, setMenuAnchor] = useState<RectCords>();
    const [linkAddress, setLinkAddress] = useState<string>();
    const [emojiBoardAnchor, setEmojiBoardAnchor] = useState<RectCords>();

    const senderDisplayName =
      getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId;
    const senderAvatarMxc = getMemberAvatarMxc(room, senderId);

    const tagColor = memberPowerTag?.color
      ? accessibleTagColors?.get(memberPowerTag.color)
      : undefined;
    const tagIconSrc = memberPowerTag?.icon
      ? getPowerTagIconSrc(mx, useAuthentication, memberPowerTag.icon)
      : undefined;

    const usernameColor = legacyUsernameColor ? colorMXID(senderId) : tagColor;

    const timeJSX = (
      <Time
        ts={mEvent.getTs()}
        compact={compactLayout}
        hour24Clock={hour24Clock}
        dateFormatString={dateFormatString}
      />
    );

    const headerJSX = !collapse && (
      <Box
        gap="300"
        direction={compactLayout ? 'RowReverse' : 'Row'}
        // Phones put the time right after the name, Slack style.
        justifyContent={phone ? 'Start' : 'SpaceBetween'}
        alignItems="Baseline"
        grow="Yes"
      >
        <Box alignItems="Baseline" gap="200">
          <Username
            as="button"
            style={{ color: usernameColor }}
            data-user-id={senderId}
            // Phones: a long-press on the name opens the profile (its contextmenu handler stops
            // propagation), so the row's long-press timer must not start under it.
            onPointerDown={phone ? (evt) => evt.stopPropagation() : undefined}
            onContextMenu={onUserClick}
            onClick={onUsernameClick}
          >
            <Text
              as="span"
              size={messageLayout === MessageLayout.Bubble ? 'T300' : 'T400'}
              truncate
            >
              <UsernameBold>{senderDisplayName}</UsernameBold>
              <StatusEmoji userId={senderId} />
            </Text>
          </Username>
          {tagIconSrc && <PowerIcon size="100" iconSrc={tagIconSrc} />}
          {agentLabel && (
            <Badge as="span" size="300" variant="Primary" fill="Soft">
              <Text as="span" size="L400">
                {t('Phone.agents.ai')}
              </Text>
            </Badge>
          )}
          {!compactLayout && timeJSX}
        </Box>
        {compactLayout && <Box shrink="No">{timeJSX}</Box>}
      </Box>
    );

    // Grouped messages hide their time until the message is hovered or focused.
    const collapsedTimeJSX = collapse && !compactLayout && (
      <Time
        className={css.CollapsedTime}
        ts={mEvent.getTs()}
        digits
        hour24Clock={hour24Clock}
        dateFormatString={dateFormatString}
      />
    );

    const avatarJSX = !collapse && messageLayout !== MessageLayout.Compact && (
      <AvatarBase
        className={messageLayout === MessageLayout.Bubble ? css.BubbleAvatarBase : undefined}
      >
        <Avatar
          className={css.MessageAvatar}
          as="button"
          size="300"
          radii="Pill"
          aria-label={t('Room.header.profile', { name: senderDisplayName })}
          data-user-id={senderId}
          onClick={onUserClick}
        >
          <UserAvatar
            userId={senderId}
            src={
              senderAvatarMxc
                ? mxcUrlToHttp(mx, senderAvatarMxc, useAuthentication, 48, 48, 'crop') ?? undefined
                : undefined
            }
            alt={senderDisplayName}
          />
        </Avatar>
      </AvatarBase>
    );

    // Shown at once, faded until the server has it (WhatsApp, Telegram, Slack). The class is
    // toggled on the same element, so a press on the row survives the server echo.
    const pending = isPendingStatus(sendStatus);
    const msgContentJSX = (
      <Box
        className={pending ? css.MessagePending : undefined}
        data-send-pending={pending || undefined}
        direction="Column"
        alignSelf="Start"
        style={{ maxWidth: '100%' }}
      >
        {reply}
        {edit && onEditId && (
          <MessageEditor
            style={{
              maxWidth: '100%',
              width: '100vw',
            }}
            roomId={room.roomId}
            room={room}
            mEvent={mEvent}
            imagePackRooms={imagePackRooms}
            onCancel={() => onEditId()}
            emojiPicker={!phone}
          />
        )}
        {!(edit && onEditId) &&
          (phone && agentLabel ? (
            // Phones: the agent's answer is a report card, titled with its provider and model.
            <div className={css.PhoneAgentCard} data-agent-card>
              <div className={css.PhoneAgentCardTitle} data-agent-card-title>
                <Icon size="100" src={Icons.Bot} />
                <Text as="span" size="Inherit" truncate>
                  {agentLabel}
                </Text>
              </div>
              {children}
            </div>
          ) : (
            children
          ))}
        {agentLabel && !phone && (
          <Text size="T200" priority="300">
            {agentLabel}
          </Text>
        )}
        <SendStatus room={room} mEvent={mEvent} status={sendStatus} />
        {reactions}
        {!mEvent.isRedacted() && (
          <MessageReminder roomId={room.roomId} eventId={mEvent.getId() ?? ''} />
        )}
        {threadSummary}
      </Box>
    );

    const handleContextMenu: MouseEventHandler<HTMLDivElement> = (evt) => {
      // Phones: the long-press handlers on the message handle it.
      if (phone) return;
      if (evt.altKey || !window.getSelection()?.isCollapsed || edit) return;
      const link = (evt.target as Element).closest('a');
      if (link && !isDesktopApp()) return;
      setLinkAddress(link?.href || undefined);
      evt.preventDefault();
      setMenuAnchor({
        x: evt.clientX,
        y: evt.clientY,
        width: 0,
        height: 0,
      });
    };

    return (
      <MessageBase
        className={classNames(css.MessageBase, justSent && RiseIn, className, {
          [css.MessageBaseBubbleCollapsed]: messageLayout === MessageLayout.Bubble && collapse,
        })}
        tabIndex={0}
        space={messageSpacing}
        collapse={collapse}
        highlight={highlight}
        selected={!!menuAnchor || !!emojiBoardAnchor || !!phoneSelected}
        {...props}
        {...(phone ? longPress : hoverProps)}
        {...focusWithinProps}
        data-swipe-reply={(phone && !edit && !mEvent.isRedacted()) || undefined}
        ref={ref}
      >
        {!phone && !edit && (hover || !!menuAnchor || !!emojiBoardAnchor) && (
          <MessageActionsBar
            room={room}
            mEvent={mEvent}
            imagePackRooms={imagePackRooms}
            relations={relations}
            canSendReaction={canSendReaction}
            canPinEvent={canPinEvent}
            canDelete={canDelete}
            hideReadReceipts={hideReadReceipts}
            showDeveloperTools={showDeveloperTools}
            onReplyClick={onReplyClick}
            onReactionToggle={onReactionToggle}
            onEditId={onEditId}
            linkAddress={menuAnchor?.width === 0 ? linkAddress : undefined}
            menuAnchor={menuAnchor}
            setMenuAnchor={setMenuAnchor}
            emojiBoardAnchor={emojiBoardAnchor}
            setEmojiBoardAnchor={setEmojiBoardAnchor}
          />
        )}
        {messageLayout === MessageLayout.Compact && (
          <CompactLayout before={headerJSX} onContextMenu={handleContextMenu}>
            {msgContentJSX}
          </CompactLayout>
        )}
        {messageLayout === MessageLayout.Bubble && (
          <BubbleLayout
            before={avatarJSX || collapsedTimeJSX}
            arrow={!!avatarJSX}
            header={headerJSX}
            onContextMenu={handleContextMenu}
          >
            {msgContentJSX}
          </BubbleLayout>
        )}
        {messageLayout !== MessageLayout.Compact && messageLayout !== MessageLayout.Bubble && (
          <ModernLayout before={avatarJSX || collapsedTimeJSX} onContextMenu={handleContextMenu}>
            {headerJSX}
            {msgContentJSX}
          </ModernLayout>
        )}
      </MessageBase>
    );
  }
);

export type EventProps = {
  room: Room;
  mEvent: MatrixEvent;
  highlight: boolean;
  canDelete?: boolean;
  messageSpacing: MessageSpacing;
  hideReadReceipts?: boolean;
  showDeveloperTools?: boolean;
};
export const Event = as<'div', EventProps>(
  (
    {
      className,
      room,
      mEvent,
      highlight,
      canDelete,
      messageSpacing,
      hideReadReceipts,
      showDeveloperTools,
      children,
      ...props
    },
    ref
  ) => {
    const { t } = useTranslation();
    const mx = useMatrixClient();
    const [hover, setHover] = useState(false);
    const { hoverProps } = useHover({ onHoverChange: setHover });
    const { focusWithinProps } = useFocusWithin({ onFocusWithinChange: setHover });
    const [menuAnchor, setMenuAnchor] = useState<RectCords>();
    const notes = useIsNotes(room.roomId);
    const stateEvent = typeof mEvent.getStateKey() === 'string';

    const handleContextMenu: MouseEventHandler<HTMLDivElement> = (evt) => {
      if (evt.altKey || !window.getSelection()?.isCollapsed) return;
      const tag = (evt.target as any).tagName;
      if (typeof tag === 'string' && tag.toLowerCase() === 'a') return;
      evt.preventDefault();
      setMenuAnchor({
        x: evt.clientX,
        y: evt.clientY,
        width: 0,
        height: 0,
      });
    };

    const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {
      const target = evt.currentTarget.parentElement?.parentElement ?? evt.currentTarget;
      setMenuAnchor(target.getBoundingClientRect());
    };

    const closeMenu = () => {
      setMenuAnchor(undefined);
    };

    return (
      <MessageBase
        className={classNames(css.MessageBase, className)}
        tabIndex={0}
        space={messageSpacing}
        autoCollapse
        highlight={highlight}
        selected={!!menuAnchor}
        {...props}
        {...hoverProps}
        {...focusWithinProps}
        ref={ref}
      >
        {(hover || !!menuAnchor) && (
          <div className={classNames(css.MessageOptionsBase, FadeIn)}>
            <Menu className={css.MessageOptionsBar} variant="Surface">
              <Box gap="100">
                <PopOut
                  anchor={menuAnchor}
                  position="Bottom"
                  align={menuAnchor?.width === 0 ? 'Start' : 'End'}
                  offset={menuAnchor?.width === 0 ? 0 : undefined}
                  content={
                    <FocusTrap
                      focusTrapOptions={{
                        initialFocus: false,
                        onDeactivate: () => setMenuAnchor(undefined),
                        clickOutsideDeactivates: true,
                        isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
                        isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
                        escapeDeactivates: stopPropagation,
                      }}
                    >
                      <Menu className={classNames(css.MessageMenu, RiseIn)}>
                        <Box direction="Column" className={css.MessageMenuGroup}>
                          {!hideReadReceipts && !notes && (
                            <MessageReadReceiptItem
                              room={room}
                              eventId={mEvent.getId() ?? ''}
                              onClose={closeMenu}
                            />
                          )}
                          {showDeveloperTools && (
                            <MessageSourceCodeItem
                              room={room}
                              mEvent={mEvent}
                              onClose={closeMenu}
                            />
                          )}
                          <MessageCopyLinkItem room={room} mEvent={mEvent} onClose={closeMenu} />
                        </Box>
                        {((!mEvent.isRedacted() && canDelete && !stateEvent) ||
                          (mEvent.getSender() !== mx.getUserId() && !stateEvent)) && (
                          <>
                            <Line size="300" />
                            <Box direction="Column" className={css.MessageMenuGroup}>
                              {!mEvent.isRedacted() && canDelete && (
                                <MessageDeleteItem
                                  room={room}
                                  mEvent={mEvent}
                                  onClose={closeMenu}
                                />
                              )}
                              {mEvent.getSender() !== mx.getUserId() && (
                                <MessageReportItem
                                  room={room}
                                  mEvent={mEvent}
                                  onClose={closeMenu}
                                />
                              )}
                            </Box>
                          </>
                        )}
                      </Menu>
                    </FocusTrap>
                  }
                >
                  <IconButton
                    variant="Surface"
                    size="300"
                    radii="300"
                    aria-label={t('Room.action.more')}
                    onClick={handleOpenMenu}
                    aria-pressed={!!menuAnchor}
                  >
                    <Icon src={Icons.HorizontalDots} size="100" />
                  </IconButton>
                </PopOut>
              </Box>
            </Menu>
          </div>
        )}
        <div onContextMenu={handleContextMenu}>{children}</div>
      </MessageBase>
    );
  }
);

/* eslint-disable react/destructuring-assignment */
import React, {
  ComponentType,
  Dispatch,
  MouseEventHandler,
  ReactNode,
  RefObject,
  SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Direction,
  EventTimeline,
  EventTimelineSet,
  EventStatus,
  EventTimelineSetHandlerMap,
  IContent,
  MatrixClient,
  MatrixEvent,
  MsgType,
  RelationType,
  Room,
  RoomEvent,
  RoomEventHandlerMap,
  Thread,
  ThreadEvent,
} from 'matrix-js-sdk';
import { HTMLReactParserOptions } from 'html-react-parser';
import classNames from 'classnames';
import { ReactEditor } from 'slate-react';
import { Editor } from 'slate';
import to from 'await-to-js';
import { useAtomValue, useSetAtom } from 'jotai';
import { Badge, Box, Chip, Icon, Scroll, Text, as, config, toRem } from 'folds';
import { isKeyHotkey } from 'is-hotkey';
import { Opts as LinkifyOpts } from 'linkifyjs';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { eventWithShortcode, factoryEventSentBy, getMxIdLocalPart } from '../../utils/matrix';
import { useIsNotes } from '../notes/useNotes';
import { dayMessageIds, isDayMessage } from '../day/dayMessages';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useVirtualPaginator, ItemRange } from '../../hooks/useVirtualPaginator';
import { useAlive } from '../../hooks/useAlive';
import { appInForeground, editableActiveElement, scrollToBottom } from '../../utils/dom';
import {
  DefaultPlaceholder,
  CompactPlaceholder,
  Reply,
  MessageBase,
  MessageUnsupportedContent,
  Time,
  MessageNotDecryptedContent,
  RedactedContent,
  MSticker,
  ImageContent,
  EventContent,
} from '../../components/message';
import {
  factoryRenderLinkifyWithMention,
  getReactCustomHtmlParser,
  LINKIFY_OPTS,
  makeMentionCustomProps,
  renderMatrixMention,
} from '../../plugins/react-custom-html-parser';
import {
  canEditEvent,
  decryptAllTimelineEvent,
  getEditedEvent,
  getEventReactions,
  getLatestEditableEvt,
  getMemberDisplayName,
  getReactionContent,
  isMembershipChanged,
  reactionOrEditEvent,
} from '../../utils/room';
import { useSetting } from '../../state/hooks/settings';
import { MessageLayout, settingsAtom } from '../../state/settings';
import { getRowEventType } from '../../utils/matrix-crypto';
import { useMatrixEventRenderer } from '../../hooks/useMatrixEventRenderer';
import { Reactions, Message, Event, EncryptedContent } from './message';
import { useMemberEventParser } from '../../hooks/useMemberEventParser';
import * as customHtmlCss from '../../styles/CustomHtml.css';
import { RoomIntro } from '../../components/room-intro';
import { readAgentActions } from '../agents/agentActions';
import { AgentActionButtons } from '../agents/AgentActionButtons';
import { readAgentSurface } from '../agents/agentUi';
import { AgentSurfaceView } from '../agents/AgentSurface';
import { readAgentSteps } from '../agents/agentSteps';
import { readApprovalNotice } from '../agents/approvals/approvalNotice';
import { RoomApproval } from '../agents/approvals/RoomApproval';
import { readIssueResult } from '../agents/approvals/issueResult';
import { RoomIssue } from '../agents/approvals/RoomIssue';
import { AgentStepList } from '../agents/AgentStepList';
import {
  isHiddenAgentEvent,
  UnlessHiddenAgentEvent,
  WithAgentReport,
} from '../agents/WithAgentReport';
import {
  getIntersectionObserverEntry,
  useIntersectionObserver,
} from '../../hooks/useIntersectionObserver';
import { markAsRead, markThreadAsRead } from '../../utils/notifications';
import { ThreadSummary } from './thread/ThreadSummary';
import { useDebounce } from '../../hooks/useDebounce';
import { getResizeObserverEntry, useResizeObserver } from '../../hooks/useResizeObserver';
import { SwipeToReply } from './SwipeToReply';
import * as css from './RoomTimeline.css';
import { TimelineMark } from './TimelineMark';
import { TimelineColumn } from './ContentColumn.css';
import { findMembershipRuns, TimelineRow } from './membershipRuns';
import { MembershipSummary } from './MembershipSummary';
import { fillSlots, slot } from '../../utils/fillSlots';
import * as messageCss from './message/styles.css';
import { haptic } from '../../plugins/android/ui';
import { inSameDay, minuteDifference, today, yesterday } from '../../utils/time';
import { createMentionElement, isEmptyEditor, moveCursor } from '../../components/editor';
import {
  getComposerDraftKey,
  roomIdToReplyDraftAtomFamily,
} from '../../state/room/roomInputDrafts';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import { GetContentCallback, MessageEvent, StateEvent } from '../../../types/matrix/room';
import { useKeyDown } from '../../hooks/useKeyDown';
import { useDocumentFocusChange } from '../../hooks/useDocumentFocusChange';
import { RenderMessageContent } from '../../components/RenderMessageContent';
import { Image } from '../../components/media';
import { ImageViewer } from '../../components/image-viewer';
import { roomToParentsAtom } from '../../state/room/roomToParents';
import { useRoomUnread } from '../../state/hooks/unread';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { useMentionClickHandler } from '../../hooks/useMentionClickHandler';
import { useSpoilerClickHandler } from '../../hooks/useSpoilerClickHandler';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useIgnoredUsers } from '../../hooks/useIgnoredUsers';
import { useImagePackRooms } from '../../hooks/useImagePackRooms';
import { useIsDirectRoom } from '../../hooks/useRoom';
import { useOpenUserRoomProfile } from '../../state/hooks/userRoomProfile';
import { useSpaceOptionally } from '../../hooks/useSpace';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { useAccessiblePowerTagColors, useGetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { useTheme } from '../../hooks/useTheme';
import { useRoomCreatorsTag } from '../../hooks/useRoomCreatorsTag';
import { usePowerLevelTags } from '../../hooks/usePowerLevelTags';
import { useRoomAgentDirectory } from '../agents/RoomAgentDirectory';
import { readWorkNotice } from '../work-notices/workNotices';
import { readEventNotice } from '../work-notices/eventNotice';
import { EventNoticeCard } from '../work-notices/EventNoticeCard';
import { useWorkSources } from '../work-notices/useWorkSources';
import { MissedOffer } from '../agents/reading/ReadingEntries';
import { useKeepMissedSince } from '../agents/reading/missed';
import { TaskCard } from '../tasks/TaskCard';
import { taskOf } from '../tasks/taskContent';
import { WorkNoticeCard } from '../work-notices/WorkNoticeCard';
import {
  AGENT_REPORT_EVENT,
  findAgentReportForAnswer,
  readAgentReport,
} from '../agents/agentEvents';

import { PROVIDER_NAMES } from '../agents/providers';
import { messagePreviewText } from '../../utils/previewText';
import { isPollStartType, POLL_END_TYPES } from '../polls/pollContent';
import { PollCard } from '../polls/PollCard';
import { PollEnd } from '../polls/PollEnd';
import { endLine } from '../polls/Poll.css';

const TimelineFloat = as<'div', css.TimelineFloatVariants>(
  ({ position, className, ...props }, ref) => (
    <Box
      className={classNames(css.TimelineFloat({ position }), className)}
      justifyContent="Center"
      alignItems="Center"
      gap="200"
      {...props}
      ref={ref}
    />
  )
);

export const getLiveTimeline = (room: Room): EventTimeline =>
  room.getUnfilteredTimelineSet().getLiveTimeline();

/** The replied event, unless the reply is only the fallback a thread message carries. */
const getShownReplyId = (mEvent: MatrixEvent): string | undefined => {
  const relation = mEvent.getWireContent()['m.relates_to'];
  if (relation?.rel_type === RelationType.Thread && relation.is_falling_back) return undefined;
  return mEvent.replyEventId;
};

export const getEventTimeline = (
  room: Room,
  eventId: string,
  timelineSet: EventTimelineSet = room.getUnfilteredTimelineSet()
): EventTimeline | undefined => timelineSet.getTimelineForEvent(eventId) ?? undefined;

export const getFirstLinkedTimeline = (
  timeline: EventTimeline,
  direction: Direction
): EventTimeline => {
  const linkedTm = timeline.getNeighbouringTimeline(direction);
  if (!linkedTm) return timeline;
  return getFirstLinkedTimeline(linkedTm, direction);
};

export const getLinkedTimelines = (timeline: EventTimeline): EventTimeline[] => {
  const firstTimeline = getFirstLinkedTimeline(timeline, Direction.Backward);
  const timelines: EventTimeline[] = [];

  for (
    let nextTimeline: EventTimeline | null = firstTimeline;
    nextTimeline;
    nextTimeline = nextTimeline.getNeighbouringTimeline(Direction.Forward)
  ) {
    timelines.push(nextTimeline);
  }
  return timelines;
};

export const timelineToEventsCount = (t: EventTimeline) => t.getEvents().length;
export const getTimelinesEventsCount = (timelines: EventTimeline[]): number => {
  const timelineEventCountReducer = (count: number, tm: EventTimeline) =>
    count + timelineToEventsCount(tm);
  return timelines.reduce(timelineEventCountReducer, 0);
};

export const getTimelineAndBaseIndex = (
  timelines: EventTimeline[],
  index: number
): [EventTimeline | undefined, number] => {
  let uptoTimelineLen = 0;
  const timeline = timelines.find((t) => {
    uptoTimelineLen += t.getEvents().length;
    if (index < uptoTimelineLen) return true;
    return false;
  });
  if (!timeline) return [undefined, 0];
  return [timeline, uptoTimelineLen - timeline.getEvents().length];
};

export const getTimelineRelativeIndex = (absoluteIndex: number, timelineBaseIndex: number) =>
  absoluteIndex - timelineBaseIndex;

export const getTimelineEvent = (timeline: EventTimeline, index: number): MatrixEvent | undefined =>
  timeline.getEvents()[index];

export const getEventIdAbsoluteIndex = (
  timelines: EventTimeline[],
  eventTimeline: EventTimeline,
  eventId: string
): number | undefined => {
  const timelineIndex = timelines.findIndex((t) => t === eventTimeline);
  if (timelineIndex === -1) return undefined;
  const eventIndex = eventTimeline.getEvents().findIndex((evt) => evt.getId() === eventId);
  if (eventIndex === -1) return undefined;
  const baseIndex = timelines
    .slice(0, timelineIndex)
    .reduce((accValue, timeline) => timeline.getEvents().length + accValue, 0);
  return baseIndex + eventIndex;
};

/** What the phone message actions sheet gets from the timeline. */
export type PhoneMessageActionsProps = {
  room: Room;
  /**
   * The message the sheet acts on; the sheet is open while set. The event object, not its ID:
   * a local echo's ID changes when the server confirms it.
   */
  mEvent?: MatrixEvent;
  onClose: () => void;
  canRedact: boolean;
  canDeleteOwn: boolean;
  canSendReaction: boolean;
  canPinEvent: boolean;
  onReply: (eventId: string) => void;
  /** Opens the message's thread with its composer focused, starting one if needed. */
  onReplyInThread?: (eventId: string) => void;
  onEdit: (eventId: string) => void;
  onReactionToggle: (eventId: string, key: string, shortcode?: string) => void;
};

/** Phones: rows styled for touch, and long-press actions in a sheet instead of hover menus. */
export type RoomTimelinePhone = {
  renderMessageActions: (props: PhoneMessageActionsProps) => ReactNode;
  /** Translated timeline words: day chips, dividers, floating chips and the report fallback. */
  labels: {
    today: string;
    yesterday: string;
    replies: (count: number) => string;
    newMessages: string;
    jumpToUnread: string;
    markAsRead: string;
    jumpToLatest: string;
    agentCompleted: (agent: string) => string;
  };
  /** The phone room intro, in place of Cinny's card at the start of the room. */
  renderIntro: (room: Room) => ReactNode;
  /** Holds the reaction viewer (a long-press on a reaction) in a bottom sheet. */
  ReactionSheet: ComponentType<{ open: boolean; onClose: () => void; children: ReactNode }>;
};

type RoomTimelineProps = {
  room: Room;
  eventId?: string;
  roomInputRef: RefObject<HTMLElement>;
  editor: Editor;
  /** Renders this thread instead of the room's main timeline. */
  thread?: Thread;
  /** Opens a thread panel; `focusComposer` puts the cursor in its composer. */
  onOpenThread?: (rootId: string, focusComposer?: boolean) => void;
  phone?: RoomTimelinePhone;
};

const PAGINATION_LIMIT = 80;

type Timeline = {
  linkedTimelines: EventTimeline[];
  range: ItemRange;
};

const useEventTimelineLoader = (
  mx: MatrixClient,
  timelineSet: EventTimelineSet,
  onLoad: (eventId: string, linkedTimelines: EventTimeline[], evtAbsIndex: number) => void,
  onError: (err: Error | null) => void
) => {
  const loadEventTimeline = useCallback(
    async (eventId: string) => {
      const [err, replyEvtTimeline] = await to(mx.getEventTimeline(timelineSet, eventId));
      if (!replyEvtTimeline) {
        onError(err ?? null);
        return;
      }
      const linkedTimelines = getLinkedTimelines(replyEvtTimeline);
      const absIndex = getEventIdAbsoluteIndex(linkedTimelines, replyEvtTimeline, eventId);

      if (absIndex === undefined) {
        onError(err ?? null);
        return;
      }

      onLoad(eventId, linkedTimelines, absIndex);
    },
    [mx, timelineSet, onLoad, onError]
  );

  return loadEventTimeline;
};

const useTimelinePagination = (
  mx: MatrixClient,
  timeline: Timeline,
  setTimeline: Dispatch<SetStateAction<Timeline>>,
  limit: number
) => {
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  const alive = useAlive();

  const handleTimelinePagination = useMemo(() => {
    let fetching = false;

    const recalibratePagination = (
      linkedTimelines: EventTimeline[],
      timelinesEventsCount: number[],
      backwards: boolean
    ) => {
      const topTimeline = linkedTimelines[0];
      const timelineMatch = (mt: EventTimeline) => (t: EventTimeline) => t === mt;

      const newLTimelines = getLinkedTimelines(topTimeline);
      const topTmIndex = newLTimelines.findIndex(timelineMatch(topTimeline));
      const topAddedTm = topTmIndex === -1 ? [] : newLTimelines.slice(0, topTmIndex);

      const topTmAddedEvt =
        timelineToEventsCount(newLTimelines[topTmIndex]) - timelinesEventsCount[0];
      const offsetRange = getTimelinesEventsCount(topAddedTm) + (backwards ? topTmAddedEvt : 0);

      setTimeline((currentTimeline) => ({
        linkedTimelines: newLTimelines,
        range:
          offsetRange > 0
            ? {
                start: currentTimeline.range.start + offsetRange,
                end: currentTimeline.range.end + offsetRange,
              }
            : { ...currentTimeline.range },
      }));
    };

    return async (backwards: boolean) => {
      if (fetching) return;
      const { linkedTimelines: lTimelines } = timelineRef.current;
      const timelinesEventsCount = lTimelines.map(timelineToEventsCount);

      const timelineToPaginate = backwards ? lTimelines[0] : lTimelines[lTimelines.length - 1];
      if (!timelineToPaginate) return;

      const paginationToken = timelineToPaginate.getPaginationToken(
        backwards ? Direction.Backward : Direction.Forward
      );
      if (
        !paginationToken &&
        getTimelinesEventsCount(lTimelines) !==
          getTimelinesEventsCount(getLinkedTimelines(timelineToPaginate))
      ) {
        recalibratePagination(lTimelines, timelinesEventsCount, backwards);
        return;
      }

      fetching = true;
      const [err] = await to(
        mx.paginateEventTimeline(timelineToPaginate, {
          backwards,
          limit,
        })
      );
      if (err) {
        // TODO: handle pagination error.
        return;
      }
      const fetchedTimeline =
        timelineToPaginate.getNeighbouringTimeline(
          backwards ? Direction.Backward : Direction.Forward
        ) ?? timelineToPaginate;
      // Decrypt all event ahead of render cycle
      const roomId = fetchedTimeline.getRoomId();
      const room = roomId ? mx.getRoom(roomId) : null;

      if (room?.hasEncryptionStateEvent()) {
        await to(decryptAllTimelineEvent(mx, fetchedTimeline));
      }

      fetching = false;
      if (alive()) {
        recalibratePagination(lTimelines, timelinesEventsCount, backwards);
      }
    };
  }, [mx, alive, setTimeline, limit]);
  return handleTimelinePagination;
};

const useLiveEventArrive = (
  room: Room,
  timelineSet: EventTimelineSet,
  onArrive: (mEvent: MatrixEvent) => void
) => {
  useEffect(() => {
    const handleTimelineEvent: EventTimelineSetHandlerMap[RoomEvent.Timeline] = (
      mEvent,
      eventRoom,
      toStartOfTimeline,
      removed,
      data
    ) => {
      if (eventRoom?.roomId !== room.roomId || !data.liveEvent) return;
      // The room re-emits thread events; each timeline only follows its own set.
      if (data.timeline && data.timeline.getTimelineSet() !== timelineSet) return;
      onArrive(mEvent);
    };
    const handleRedaction: RoomEventHandlerMap[RoomEvent.Redaction] = (mEvent, eventRoom) => {
      if (eventRoom?.roomId !== room.roomId) return;
      onArrive(mEvent);
    };

    room.on(RoomEvent.Timeline, handleTimelineEvent);
    room.on(RoomEvent.Redaction, handleRedaction);
    return () => {
      room.removeListener(RoomEvent.Timeline, handleTimelineEvent);
      room.removeListener(RoomEvent.Redaction, handleRedaction);
    };
  }, [room, timelineSet, onArrive]);
};

// A cancelled local echo leaves the timeline; drop it from the rendered range.
const useLocalEchoCancel = (room: Room, onCancel: () => void) => {
  useEffect(() => {
    const handleLocalEcho: RoomEventHandlerMap[RoomEvent.LocalEchoUpdated] = (mEvent, r) => {
      if (r.roomId !== room.roomId || mEvent.status !== EventStatus.CANCELLED) return;
      onCancel();
    };
    room.on(RoomEvent.LocalEchoUpdated, handleLocalEcho);
    return () => {
      room.removeListener(RoomEvent.LocalEchoUpdated, handleLocalEcho);
    };
  }, [room, onCancel]);
};

const useLiveTimelineRefresh = (room: Room, thread: Thread | undefined, onRefresh: () => void) => {
  useEffect(() => {
    if (thread) {
      // A thread replaces its live timeline once its first page is fetched.
      const handleThreadReset = () => onRefresh();
      thread.on(RoomEvent.TimelineReset, handleThreadReset);
      return () => {
        thread.removeListener(RoomEvent.TimelineReset, handleThreadReset);
      };
    }
    const handleTimelineRefresh: RoomEventHandlerMap[RoomEvent.TimelineRefresh] = (r) => {
      if (r.roomId !== room.roomId) return;
      onRefresh();
    };

    room.on(RoomEvent.TimelineRefresh, handleTimelineRefresh);
    return () => {
      room.removeListener(RoomEvent.TimelineRefresh, handleTimelineRefresh);
    };
  }, [room, thread, onRefresh]);
};

const getActiveLiveTimeline = (room: Room, thread?: Thread): EventTimeline =>
  thread ? thread.liveTimeline : getLiveTimeline(room);

const getInitialTimeline = (room: Room, thread?: Thread) => {
  const linkedTimelines = getLinkedTimelines(getActiveLiveTimeline(room, thread));
  const evLength = getTimelinesEventsCount(linkedTimelines);
  return {
    linkedTimelines,
    range: {
      start: Math.max(evLength - PAGINATION_LIMIT, 0),
      end: evLength,
    },
  };
};

const getEmptyTimeline = () => ({
  range: { start: 0, end: 0 },
  linkedTimelines: [],
});

const getRoomUnreadInfo = (room: Room, scrollTo = false) => {
  const readUptoEventId = room.getEventReadUpTo(room.client.getUserId() ?? '');
  if (!readUptoEventId) return undefined;
  const evtTimeline = getEventTimeline(room, readUptoEventId);
  const latestTimeline = evtTimeline && getFirstLinkedTimeline(evtTimeline, Direction.Forward);
  return {
    readUptoEventId,
    inLiveTimeline: latestTimeline === room.getLiveTimeline(),
    scrollTo,
  };
};

export function RoomTimeline({
  room,
  eventId,
  roomInputRef,
  editor,
  thread,
  onOpenThread,
  phone,
}: RoomTimelineProps) {
  const mx = useMatrixClient();
  const activeTimelineSet = thread ? thread.timelineSet : room.getUnfilteredTimelineSet();
  const useAuthentication = useMediaAuthentication();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const [layoutSetting] = useSetting(settingsAtom, 'messageLayout');
  // Phones always use Slack-style rows.
  const messageLayout = phone ? MessageLayout.Modern : layoutSetting;
  const [swipeToReply] = useSetting(settingsAtom, 'swipeToReply');
  const [phoneActionsEvent, setPhoneActionsEvent] = useState<MatrixEvent>();
  const openPhoneActions = useCallback(
    (id: string) => {
      const target = room.findEventById(id);
      if (!target) return;
      haptic('tick');
      setPhoneActionsEvent(target);
    },
    [room]
  );
  const closePhoneActions = useCallback(() => setPhoneActionsEvent(undefined), []);
  const [messageSpacing] = useSetting(settingsAtom, 'messageSpacing');
  const [roleNameColors] = useSetting(settingsAtom, 'roleNameColors');
  const direct = useIsDirectRoom();
  const notes = useIsNotes(room.roomId);
  const [membershipHidden] = useSetting(settingsAtom, 'hideMembershipEvents');
  // Who joined and what it is called say nothing in one's own notes.
  const hideMembershipEvents = membershipHidden || notes;
  const [hideNickAvatarEvents] = useSetting(settingsAtom, 'hideNickAvatarEvents');
  const [mediaAutoLoad] = useSetting(settingsAtom, 'mediaAutoLoad');
  const [urlPreview] = useSetting(settingsAtom, 'urlPreview');
  const [encUrlPreview] = useSetting(settingsAtom, 'encUrlPreview');
  const showUrlPreview = room.hasEncryptionStateEvent() ? encUrlPreview : urlPreview;
  const [showHiddenEvents] = useSetting(settingsAtom, 'showHiddenEvents');
  // Pages and appointments are kept in the person's own room, and shown in My day.
  // The account's lists tell those this device can't read.
  const listed = notes ? dayMessageIds(mx) : undefined;
  const inMyDay = (event: MatrixEvent) =>
    notes && !showHiddenEvents && (isDayMessage(event) || !!listed?.has(event.getId()));
  const [showDeveloperTools] = useSetting(settingsAtom, 'developerTools');

  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [dateFormatString] = useSetting(settingsAtom, 'dateFormatString');

  const ignoredUsersList = useIgnoredUsers();
  const ignoredUsersSet = useMemo(() => new Set(ignoredUsersList), [ignoredUsersList]);

  const setReplyDraft = useSetAtom(
    roomIdToReplyDraftAtomFamily(getComposerDraftKey(room.roomId, thread?.id))
  );
  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);

  const creatorsTag = useRoomCreatorsTag();
  const powerLevelTags = usePowerLevelTags(room, powerLevels);
  const getMemberPowerTag = useGetMemberPowerTag(room, creators, powerLevels);

  const theme = useTheme();
  const accessiblePowerTagColors = useAccessiblePowerTagColors(
    theme.kind,
    creatorsTag,
    powerLevelTags
  );

  const permissions = useRoomPermissions(creators, powerLevels);

  const canRedact = permissions.action('redact', mx.getSafeUserId());
  const canDeleteOwn = permissions.event(MessageEvent.RoomRedaction, mx.getSafeUserId());
  const canSendReaction = permissions.event(MessageEvent.Reaction, mx.getSafeUserId());
  const canPinEvent = permissions.stateEvent(StateEvent.RoomPinnedEvents, mx.getSafeUserId());
  const [editId, setEditId] = useState<string>();
  /** Membership events whose run is unfolded; IDs, so a run keeps its state as it grows. */
  const [openMembershipRuns, setOpenMembershipRuns] = useState<ReadonlySet<string>>(new Set());

  const roomToParents = useAtomValue(roomToParentsAtom);
  const unread = useRoomUnread(room.roomId, roomToUnreadAtom);
  const { navigateRoom } = useRoomNavigate();
  const mentionClickHandler = useMentionClickHandler(room.roomId);
  const spoilerClickHandler = useSpoilerClickHandler();
  const openUserRoomProfile = useOpenUserRoomProfile();
  const space = useSpaceOptionally();

  const imagePackRooms: Room[] = useImagePackRooms(room.roomId, roomToParents);

  const getUnreadInfo = useCallback(
    (scrollTo = false) => (thread ? undefined : getRoomUnreadInfo(room, scrollTo)),
    [room, thread]
  );
  const markTimelineAsRead = useCallback(() => {
    if (thread) {
      markThreadAsRead(mx, thread, hideActivity);
      return;
    }
    markAsRead(mx, room.roomId, hideActivity);
  }, [mx, room, thread, hideActivity]);
  const [unreadInfo, setUnreadInfo] = useState(() => getUnreadInfo(true));
  const readUptoEventIdRef = useRef<string>();
  if (unreadInfo) {
    readUptoEventIdRef.current = unreadInfo.readUptoEventId;
  }
  useKeepMissedSince(room, unreadInfo?.readUptoEventId);

  const atBottomAnchorRef = useRef<HTMLElement>(null);
  const [atBottom, setAtBottom] = useState<boolean>(true);
  const atBottomRef = useRef(atBottom);
  atBottomRef.current = atBottom;

  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollToBottomRef = useRef({
    count: 0,
    smooth: true,
  });

  const [focusItem, setFocusItem] = useState<
    | {
        index: number;
        scrollTo: boolean;
        highlight: boolean;
      }
    | undefined
  >();
  const alive = useAlive();

  const linkifyOpts = useMemo<LinkifyOpts>(
    () => ({
      ...LINKIFY_OPTS,
      render: factoryRenderLinkifyWithMention((href) =>
        renderMatrixMention(mx, room.roomId, href, makeMentionCustomProps(mentionClickHandler))
      ),
    }),
    [mx, room, mentionClickHandler]
  );
  const htmlReactParserOptions = useMemo<HTMLReactParserOptions>(
    () =>
      getReactCustomHtmlParser(mx, room.roomId, {
        linkifyOpts,
        useAuthentication,
        handleSpoilerClick: spoilerClickHandler,
        handleMentionClick: mentionClickHandler,
      }),
    [mx, room, linkifyOpts, spoilerClickHandler, mentionClickHandler, useAuthentication]
  );
  const parseMemberEvent = useMemberEventParser();

  const [timeline, setTimeline] = useState<Timeline>(() =>
    eventId ? getEmptyTimeline() : getInitialTimeline(room, thread)
  );
  const eventsLength = getTimelinesEventsCount(timeline.linkedTimelines);
  const liveTimelineLinked =
    timeline.linkedTimelines[timeline.linkedTimelines.length - 1] ===
    getActiveLiveTimeline(room, thread);
  const canPaginateBack =
    typeof timeline.linkedTimelines[0]?.getPaginationToken(Direction.Backward) === 'string';
  const rangeAtStart = timeline.range.start === 0;
  const rangeAtEnd = timeline.range.end === eventsLength;
  const atLiveEndRef = useRef(liveTimelineLinked && rangeAtEnd);
  atLiveEndRef.current = liveTimelineLinked && rangeAtEnd;

  const handleTimelinePagination = useTimelinePagination(
    mx,
    timeline,
    setTimeline,
    PAGINATION_LIMIT
  );

  const getScrollElement = useCallback(() => scrollRef.current, []);

  const { getItems, scrollToItem, scrollToElement, observeBackAnchor, observeFrontAnchor } =
    useVirtualPaginator({
      count: eventsLength,
      limit: PAGINATION_LIMIT,
      range: timeline.range,
      onRangeChange: useCallback((r) => setTimeline((cs) => ({ ...cs, range: r })), []),
      getScrollElement,
      getItemElement: useCallback(
        (index: number) =>
          (scrollRef.current?.querySelector(`[data-message-item="${index}"]`) as HTMLElement) ??
          undefined,
        []
      ),
      onEnd: handleTimelinePagination,
    });

  const loadEventTimeline = useEventTimelineLoader(
    mx,
    activeTimelineSet,
    useCallback(
      (evtId, lTimelines, evtAbsIndex) => {
        if (!alive()) return;
        const evLength = getTimelinesEventsCount(lTimelines);

        setFocusItem({
          index: evtAbsIndex,
          scrollTo: true,
          highlight: evtId !== readUptoEventIdRef.current,
        });
        setTimeline({
          linkedTimelines: lTimelines,
          range: {
            start: Math.max(evtAbsIndex - PAGINATION_LIMIT, 0),
            end: Math.min(evtAbsIndex + PAGINATION_LIMIT, evLength),
          },
        });
      },
      [alive]
    ),
    useCallback(() => {
      if (!alive()) return;
      setTimeline(getInitialTimeline(room, thread));
      scrollToBottomRef.current.count += 1;
      scrollToBottomRef.current.smooth = false;
    }, [alive, room, thread])
  );

  useLiveEventArrive(
    room,
    activeTimelineSet,
    useCallback(
      (mEvt: MatrixEvent) => {
        // A message the user just sent (its local echo) brings them to the latest, as in
        // WhatsApp, Telegram and Slack; their reactions and edits do not.
        const justSent =
          mEvt.getSender() === mx.getUserId() &&
          mEvt.status !== null &&
          getRowEventType(mEvt) === MessageEvent.RoomMessage &&
          !mEvt.isRelation(RelationType.Replace);
        if (justSent && !atBottomRef.current) {
          if (eventId) navigateRoom(room.roomId, undefined, { replace: true });
          setTimeline(getInitialTimeline(room, thread));
          scrollToBottomRef.current.count += 1;
          scrollToBottomRef.current.smooth = false;
          return;
        }
        // if user is at bottom of timeline
        // keep paginating timeline and conditionally mark as read
        // otherwise we update timeline without paginating
        // so timeline can be updated with evt like: edits, reactions etc
        if (atBottomRef.current) {
          if (appInForeground() && (!unreadInfo || mEvt.getSender() === mx.getUserId())) {
            // Check if the app is in front (user is actively viewing it),
            // and either there are no unread messages or the latest message is from the current user.
            // If either condition is met, trigger the markAsRead function to send a read receipt.
            requestAnimationFrame(() => markTimelineAsRead());
          }

          if (!appInForeground() && !unreadInfo) {
            setUnreadInfo(getUnreadInfo());
          }

          scrollToBottomRef.current.count += 1;
          scrollToBottomRef.current.smooth = true;

          setTimeline((ct) => ({
            ...ct,
            range: {
              // Keep short timelines intact so back pagination cannot interrupt the live scroll.
              start:
                ct.range.end - ct.range.start >= PAGINATION_LIMIT
                  ? ct.range.start + 1
                  : ct.range.start,
              end: ct.range.end + 1,
            },
          }));
          return;
        }
        setTimeline((ct) => ({ ...ct }));
        if (!unreadInfo) {
          setUnreadInfo(getUnreadInfo());
        }
      },
      [mx, unreadInfo, getUnreadInfo, markTimelineAsRead, eventId, navigateRoom, room, thread]
    )
  );

  const handleOpenEvent = useCallback(
    async (
      evtId: string,
      highlight = true,
      onScroll: ((scrolled: boolean) => void) | undefined = undefined
    ) => {
      const evtTimeline = getEventTimeline(room, evtId, activeTimelineSet);
      const absoluteIndex =
        evtTimeline && getEventIdAbsoluteIndex(timeline.linkedTimelines, evtTimeline, evtId);

      if (typeof absoluteIndex === 'number') {
        const scrolled = scrollToItem(absoluteIndex, {
          behavior: 'smooth',
          align: 'center',
          stopInView: true,
        });
        if (onScroll) onScroll(scrolled);
        setFocusItem({
          index: absoluteIndex,
          scrollTo: false,
          highlight,
        });
      } else {
        setTimeline(getEmptyTimeline());
        loadEventTimeline(evtId);
      }
    },
    [room, activeTimelineSet, timeline, scrollToItem, loadEventTimeline]
  );

  useLocalEchoCancel(
    room,
    useCallback(() => {
      setTimeline((ct) => {
        const count = getTimelinesEventsCount(ct.linkedTimelines);
        return {
          ...ct,
          range: {
            start: Math.min(ct.range.start, count),
            end: Math.min(ct.range.end, count),
          },
        };
      });
    }, [])
  );

  useLiveTimelineRefresh(
    room,
    thread,
    useCallback(() => {
      if (liveTimelineLinked || thread) {
        setTimeline(getInitialTimeline(room, thread));
      }
    }, [room, thread, liveTimelineLinked])
  );

  // Stay at bottom when room editor resize
  useResizeObserver(
    useMemo(() => {
      let mounted = false;
      return (entries) => {
        if (!mounted) {
          // skip initial mounting call
          mounted = true;
          return;
        }
        if (!roomInputRef.current) return;
        const editorBaseEntry = getResizeObserverEntry(roomInputRef.current, entries);
        const scrollElement = getScrollElement();
        if (!editorBaseEntry || !scrollElement) return;

        if (atBottomRef.current) {
          scrollToBottom(scrollElement);
        }
      };
    }, [getScrollElement, roomInputRef]),
    useCallback(() => roomInputRef.current, [roomInputRef])
  );

  // Phones key rows by the local echo's transaction ID, which survives the remote echo,
  // so a long-press that starts before the server confirms a message is not lost.
  const rowKey = (mEvent: MatrixEvent): string =>
    mEvent.getTxnId() || mEvent.getUnsigned().transaction_id || mEvent.getId() || '';

  // At the bottom, stay there while the content grows (a message decrypted, an image loaded).
  useEffect(() => {
    const scrollElement = getScrollElement();
    const content = scrollElement?.firstElementChild;
    if (!scrollElement || !content) return undefined;
    let height = content.clientHeight;
    const observer = new ResizeObserver(() => {
      const grew = content.clientHeight > height;
      height = content.clientHeight;
      if (grew && atBottomRef.current) scrollToBottom(scrollElement);
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [getScrollElement]);

  // Phones: the keyboard shrinks the timeline from below; keep the latest message in view.
  const isPhone = !!phone;
  useEffect(() => {
    const scrollElement = isPhone ? getScrollElement() : null;
    if (!scrollElement) return undefined;
    let height = scrollElement.clientHeight;
    const observer = new ResizeObserver(() => {
      if (scrollElement.clientHeight === height) return;
      height = scrollElement.clientHeight;
      if (atBottomRef.current) scrollToBottom(scrollElement);
    });
    observer.observe(scrollElement);
    return () => observer.disconnect();
  }, [isPhone, getScrollElement]);

  const tryAutoMarkAsRead = useCallback(() => {
    const readUptoEventId = readUptoEventIdRef.current;
    if (!readUptoEventId || thread) {
      requestAnimationFrame(() => markTimelineAsRead());
      return;
    }
    const evtTimeline = getEventTimeline(room, readUptoEventId);
    const latestTimeline = evtTimeline && getFirstLinkedTimeline(evtTimeline, Direction.Forward);
    if (latestTimeline === room.getLiveTimeline()) {
      requestAnimationFrame(() => markTimelineAsRead());
    }
  }, [room, thread, markTimelineAsRead]);

  const debounceSetAtBottom = useDebounce(
    useCallback((entry: IntersectionObserverEntry) => {
      if (!entry.isIntersecting) setAtBottom(false);
    }, []),
    { wait: 1000 }
  );
  useIntersectionObserver(
    useCallback(
      (entries) => {
        const target = atBottomAnchorRef.current;
        if (!target) return;
        const targetEntry = getIntersectionObserverEntry(target, entries);
        if (targetEntry) debounceSetAtBottom(targetEntry);
        if (targetEntry?.isIntersecting && atLiveEndRef.current) {
          setAtBottom(true);
          if (appInForeground()) {
            tryAutoMarkAsRead();
          }
        }
      },
      [debounceSetAtBottom, tryAutoMarkAsRead]
    ),
    useCallback(
      () => ({
        root: getScrollElement(),
        rootMargin: '100px',
      }),
      [getScrollElement]
    ),
    useCallback(() => atBottomAnchorRef.current, [])
  );

  useDocumentFocusChange(
    useCallback(
      (inFocus) => {
        if (inFocus && atBottomRef.current) {
          if (unreadInfo?.inLiveTimeline) {
            handleOpenEvent(unreadInfo.readUptoEventId, false, (scrolled) => {
              // the unread event is already in view
              // so, try mark as read;
              if (!scrolled) {
                tryAutoMarkAsRead();
              }
            });
            return;
          }
          tryAutoMarkAsRead();
        }
      },
      [tryAutoMarkAsRead, unreadInfo, handleOpenEvent]
    )
  );

  // Handle up arrow edit
  useKeyDown(
    window,
    useCallback(
      (evt) => {
        if (
          isKeyHotkey('arrowup', evt) &&
          editableActiveElement() &&
          document.activeElement?.getAttribute('data-editable-name') ===
            (thread ? 'ThreadInput' : 'RoomInput') &&
          isEmptyEditor(editor)
        ) {
          const editableEvt = getLatestEditableEvt(getActiveLiveTimeline(room, thread), (mEvt) =>
            canEditEvent(mx, mEvt)
          );
          const editableEvtId = editableEvt?.getId();
          if (!editableEvtId) return;
          setEditId(editableEvtId);
          evt.preventDefault();
        }
      },
      [mx, room, thread, editor]
    )
  );

  useEffect(() => {
    if (eventId) {
      setTimeline(getEmptyTimeline());
      loadEventTimeline(eventId);
    }
  }, [eventId, loadEventTimeline]);

  // Scroll to bottom on initial timeline load
  useLayoutEffect(() => {
    const scrollEl = scrollRef.current;
    if (scrollEl) {
      scrollToBottom(scrollEl);
    }
  }, []);

  // if live timeline is linked and unreadInfo change
  // Scroll to last read message
  useLayoutEffect(() => {
    const { readUptoEventId, inLiveTimeline, scrollTo } = unreadInfo ?? {};
    if (readUptoEventId && inLiveTimeline && scrollTo) {
      const linkedTimelines = getLinkedTimelines(getLiveTimeline(room));
      const evtTimeline = getEventTimeline(room, readUptoEventId);
      const absoluteIndex =
        evtTimeline && getEventIdAbsoluteIndex(linkedTimelines, evtTimeline, readUptoEventId);
      if (absoluteIndex) {
        scrollToItem(absoluteIndex, {
          behavior: 'instant',
          align: 'start',
          stopInView: true,
        });
      }
    }
  }, [room, unreadInfo, scrollToItem]);

  // A jump to a membership event unfolds the run that holds it.
  const { linkedTimelines } = timeline;
  useEffect(() => {
    if (!focusItem?.highlight) return;
    const [focusTimeline, baseIndex] = getTimelineAndBaseIndex(linkedTimelines, focusItem.index);
    const focusEvent =
      focusTimeline && getTimelineEvent(focusTimeline, focusItem.index - baseIndex);
    const focusId = focusEvent?.getId();
    if (focusId && focusEvent?.getType() === StateEvent.RoomMember) {
      setOpenMembershipRuns((current) => new Set(current).add(focusId));
    }
  }, [focusItem, linkedTimelines]);

  // scroll to focused message
  useLayoutEffect(() => {
    if (focusItem && focusItem.scrollTo) {
      scrollToItem(focusItem.index, {
        behavior: 'instant',
        align: 'center',
        stopInView: true,
      });
    }

    setTimeout(() => {
      if (!alive()) return;
      setFocusItem((currentItem) => {
        if (currentItem === focusItem) return undefined;
        return currentItem;
      });
    }, 2000);
  }, [alive, focusItem, scrollToItem]);

  // scroll to bottom of timeline
  const scrollToBottomCount = scrollToBottomRef.current.count;
  useLayoutEffect(() => {
    if (scrollToBottomCount > 0) {
      const scrollEl = scrollRef.current;
      if (scrollEl)
        scrollToBottom(scrollEl, scrollToBottomRef.current.smooth ? 'smooth' : 'instant');
    }
  }, [scrollToBottomCount]);

  // Remove unreadInfo on mark as read
  useEffect(() => {
    if (!unread) {
      setUnreadInfo(undefined);
    }
  }, [unread]);

  // scroll out of view msg editor in view.
  useEffect(() => {
    if (editId) {
      const editMsgElement =
        (scrollRef.current?.querySelector(`[data-message-id="${editId}"]`) as HTMLElement) ??
        undefined;
      if (editMsgElement) {
        scrollToElement(editMsgElement, {
          align: 'center',
          behavior: 'smooth',
          stopInView: true,
        });
      }
    }
  }, [scrollToElement, editId]);

  const handleJumpToLatest = () => {
    if (eventId) {
      navigateRoom(room.roomId, undefined, { replace: true });
    }
    setTimeline(getInitialTimeline(room, thread));
    scrollToBottomRef.current.count += 1;
    scrollToBottomRef.current.smooth = false;
  };

  const handleJumpToUnread = () => {
    if (unreadInfo?.readUptoEventId) {
      setTimeline(getEmptyTimeline());
      loadEventTimeline(unreadInfo.readUptoEventId);
    }
  };

  const handleMarkAsRead = () => {
    markTimelineAsRead();
  };

  const handleOpenReply: MouseEventHandler = useCallback(
    async (evt) => {
      const targetId = evt.currentTarget.getAttribute('data-event-id');
      if (!targetId) return;
      handleOpenEvent(targetId);
    },
    [handleOpenEvent]
  );

  const handleUserClick: MouseEventHandler<HTMLButtonElement> = useCallback(
    (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      const userId = evt.currentTarget.getAttribute('data-user-id');
      if (!userId) {
        console.warn('Button should have "data-user-id" attribute!');
        return;
      }
      openUserRoomProfile(
        room.roomId,
        space?.roomId,
        userId,
        evt.currentTarget.getBoundingClientRect()
      );
    },
    [room, space, openUserRoomProfile]
  );
  const handleUsernameClick: MouseEventHandler<HTMLButtonElement> = useCallback(
    (evt) => {
      evt.preventDefault();
      const userId = evt.currentTarget.getAttribute('data-user-id');
      if (!userId) {
        console.warn('Button should have "data-user-id" attribute!');
        return;
      }
      const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
      editor.insertNode(
        createMentionElement(
          userId,
          name.startsWith('@') ? name : `@${name}`,
          userId === mx.getUserId()
        )
      );
      ReactEditor.focus(editor);
      moveCursor(editor);
    },
    [mx, room, editor]
  );

  const replyTo = useCallback(
    (replyId: string, startThread = false) => {
      if (startThread && onOpenThread) {
        onOpenThread(replyId, true);
        return;
      }
      const replyEvt = room.findEventById(replyId);
      if (!replyEvt) return;
      const editedReply =
        getEditedEvent(replyId, replyEvt, activeTimelineSet) ??
        getEditedEvent(replyId, replyEvt, room.getUnfilteredTimelineSet());
      const content: IContent = editedReply?.getContent()['m.new_content'] ?? replyEvt.getContent();
      const { formatted_body: formattedBody } = content;
      const body = isPollStartType(replyEvt.getType()) ? messagePreviewText(content) : content.body;
      const { 'm.relates_to': relation } = startThread
        ? { 'm.relates_to': { rel_type: 'm.thread', event_id: replyId } }
        : replyEvt.getWireContent();
      const senderId = replyEvt.getSender();
      if (senderId && typeof body === 'string') {
        setReplyDraft({
          userId: senderId,
          eventId: replyId,
          body,
          formattedBody,
          relation,
        });
        setTimeout(() => ReactEditor.focus(editor), 100);
      }
    },
    [room, activeTimelineSet, setReplyDraft, editor, onOpenThread]
  );

  const handleReplyClick: MouseEventHandler<HTMLButtonElement> = useCallback(
    (evt, startThread = false) => {
      const replyId = evt.currentTarget.getAttribute('data-event-id');
      if (!replyId) {
        console.warn('Button should have "data-event-id" attribute!');
        return;
      }
      replyTo(replyId, startThread);
    },
    [replyTo]
  );

  const handleReactionToggle = useCallback(
    (targetEventId: string, key: string, shortcode?: string) => {
      // A thread root keeps its reactions in the room's main timeline set.
      const relations =
        getEventReactions(activeTimelineSet, targetEventId) ??
        getEventReactions(room.getUnfilteredTimelineSet(), targetEventId);
      const allReactions = relations?.getSortedAnnotationsByKey() ?? [];
      const [, reactionsSet] = allReactions.find(([k]) => k === key) ?? [];
      const reactions = reactionsSet ? Array.from(reactionsSet) : [];
      const myReaction = reactions.find(factoryEventSentBy(mx.getUserId()!));

      if (myReaction && !!myReaction?.isRelation()) {
        mx.redactEvent(room.roomId, myReaction.getId()!);
        return;
      }
      const rShortcode =
        shortcode ||
        (reactions.find(eventWithShortcode)?.getContent().shortcode as string | undefined);
      mx.sendEvent(
        room.roomId,
        MessageEvent.Reaction as any,
        getReactionContent(targetEventId, key, rShortcode)
      );
    },
    [mx, room, activeTimelineSet]
  );
  const handleEdit = useCallback(
    (editEvtId?: string) => {
      if (editEvtId) {
        setEditId(editEvtId);
        return;
      }
      setEditId(undefined);
      ReactEditor.focus(editor);
    },
    [editor]
  );
  const { t, i18n } = useTranslation();

  const roomAgents = useRoomAgentDirectory();
  const workSources = useWorkSources(room);

  // Thread replies are not in the main timeline: link to the thread instead.
  const getReplyThreadRootId = useCallback(
    (replyEventId?: string, threadRootId?: string) => {
      if (thread) return undefined;
      if (threadRootId) return threadRootId;
      return replyEventId && room.getThread(replyEventId) ? replyEventId : undefined;
    },
    [room, thread]
  );
  const handleOpenThreadClick: MouseEventHandler = useCallback(
    (evt) => {
      const rootId = evt.currentTarget.getAttribute('data-event-id');
      if (rootId && onOpenThread) onOpenThread(rootId);
    },
    [onOpenThread]
  );
  const renderThreadSummary = (rootId: string) => {
    if (thread || !onOpenThread) return undefined;
    const rootThread = room.getThread(rootId);
    return rootThread ? (
      <ThreadSummary room={room} thread={rootThread} onOpen={onOpenThread} phone={!!phone} />
    ) : undefined;
  };

  // A new thread turns an existing message into a root: re-render to show its summary.
  useEffect(() => {
    if (thread) return undefined;
    const handleNewThread = () => setTimeline((ct) => ({ ...ct }));
    room.on(ThreadEvent.New, handleNewThread);
    return () => {
      room.removeListener(ThreadEvent.New, handleNewThread);
    };
  }, [room, thread]);

  /** The buttons of an agent's message (from its latest edit), if it offers any. */
  const isRoomAgent = (userId: string | undefined) =>
    !!userId && roomAgents.some(({ matrixUserId }) => matrixUserId === userId);

  /** A pull request, build or the like from an account the room trusts for them. */
  const getWorkNotice = (mEvent: MatrixEvent, getContent: GetContentCallback) =>
    !mEvent.isRedacted() && workSources.includes(mEvent.getSender() ?? '')
      ? readWorkNotice(getContent())
      : undefined;

  /**
   * What an agent draws in place of its message's text: the tools it is calling for an answer,
   * a call that waits for an administrator, or an interface it built. A work notice that says
   * it all takes the text's place too, and so does a poll.
   */
  const renderAgentContent = (mEvent: MatrixEvent, getContent: GetContentCallback) => {
    if (mEvent.isRedacted()) return null;
    if (isPollStartType(mEvent.getType())) {
      const content = getContent() as Record<string, unknown>;
      return (
        <PollCard
          room={room}
          mEvent={mEvent}
          content={content}
          edited={content !== mEvent.getOriginalContent()}
          phone={!!phone}
        />
      );
    }
    if (taskOf(mEvent)) return <TaskCard room={room} mEvent={mEvent} />;
    const notice = getWorkNotice(mEvent, getContent);
    if (notice?.complete) return <WorkNoticeCard notice={notice} />;
    if (workSources.includes(mEvent.getSender() ?? '')) {
      const event = readEventNotice(getContent());
      if (event) return <EventNoticeCard notice={event} />;
    }
    const agent = roomAgents.find(({ matrixUserId }) => matrixUserId === mEvent.getSender());
    if (!agent) return null;
    const content = getContent() as Record<string, unknown>;
    const steps = readAgentSteps(content);
    if (steps) return <AgentStepList agentName={agent.name} steps={steps} />;
    const approval = readApprovalNotice(content);
    if (approval) {
      return <RoomApproval room={room} notice={approval} agentName={agent.name} phone={!!phone} />;
    }
    const issue = readIssueResult(content);
    if (issue) return <RoomIssue result={issue} />;
    // An interface the agent built (A2UI), drawn in place of the text.
    const surface = readAgentSurface(content);
    return surface ? (
      <AgentSurfaceView
        room={room}
        message={mEvent}
        agentName={agent.name}
        surface={surface}
        phone={!!phone}
      />
    ) : null;
  };

  /** The card under a work notice whose text says what happened. */
  const renderWorkNoticeBelow = (mEvent: MatrixEvent, getContent: GetContentCallback) => {
    const notice = getWorkNotice(mEvent, getContent);
    if (!notice || notice.complete) return null;
    const { body } = getContent() as { body?: unknown };
    return <WorkNoticeCard notice={notice} text={typeof body === 'string' ? body : ''} />;
  };

  const renderAgentActions = (mEvent: MatrixEvent, getContent: GetContentCallback) => {
    if (mEvent.isRedacted()) return null;
    const agent = roomAgents.find(({ matrixUserId }) => matrixUserId === mEvent.getSender());
    if (!agent) return null;
    const actions = readAgentActions(getContent() as Record<string, unknown>);
    if (actions.length === 0) return null;
    return (
      <AgentActionButtons
        room={room}
        message={mEvent}
        agentName={agent.name}
        actions={actions}
        revision={mEvent.replacingEventId() ?? mEvent.getId()}
        phone={!!phone}
      />
    );
  };

  /** One line that says who ended which poll, and opens it. */
  const renderPollEnd = (mEventId: string, mEvent: MatrixEvent, item: number) => (
    <PollEnd key={rowKey(mEvent)} room={room} mEvent={mEvent}>
      {(line, pollId) => (
        <Event
          data-message-item={item}
          data-message-id={mEventId}
          room={room}
          mEvent={mEvent}
          highlight={focusItem?.index === item && focusItem.highlight}
          messageSpacing={messageSpacing}
          canDelete={canRedact || (canDeleteOwn && mEvent.getSender() === mx.getUserId())}
          hideReadReceipts={hideActivity}
          showDeveloperTools={showDeveloperTools}
        >
          <EventContent
            messageLayout={messageLayout}
            time={
              <Time
                ts={mEvent.getTs()}
                compact={messageLayout === MessageLayout.Compact}
                hour24Clock={hour24Clock}
                dateFormatString={dateFormatString}
              />
            }
            iconSrc={Icons.Chart}
            content={
              <Text size="T300" priority="300" style={{ minWidth: 0 }}>
                <button type="button" className={endLine} onClick={() => handleOpenEvent(pollId)}>
                  {line}
                </button>
              </Text>
            }
          />
        </Event>
      )}
    </PollEnd>
  );

  const renderMatrixEvent = useMatrixEventRenderer<
    [string, MatrixEvent, number, EventTimelineSet, boolean]
  >(
    {
      [AGENT_REPORT_EVENT]: (mEventId, mEvent, item) => {
        const report = readAgentReport(mEvent, roomAgents);
        if (!report) return null;
        const answer = room.findEventById(report.answerId);
        const canOpenAnswer =
          answer?.getSender() === mEvent.getSender() &&
          answer?.getType() === MessageEvent.RoomMessage &&
          answer.getContent().msgtype === MsgType.Notice &&
          !answer.isRedacted();
        // The answer already carries the AI badge and the provider line, so the
        // separate card is only a fallback while the answer is not loaded.
        if (canOpenAnswer) return null;
        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={focusItem?.index === item && focusItem.highlight}
            messageSpacing={messageSpacing}
            canDelete={canRedact || (canDeleteOwn && mEvent.getSender() === mx.getUserId())}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={
                <Time
                  ts={mEvent.getTs()}
                  compact={messageLayout === MessageLayout.Compact}
                  hour24Clock={hour24Clock}
                  dateFormatString={dateFormatString}
                />
              }
              iconSrc={Icons.Code}
              content={
                <Box
                  className={phone ? messageCss.PhoneAgentCard : undefined}
                  grow="Yes"
                  direction="Column"
                  gap="100"
                  alignItems="Start"
                >
                  <Box gap="200" alignItems="Center" wrap="Wrap">
                    <Badge as="span" size="300" variant="Primary" fill="Soft">
                      <Text size="L400">{t('Phone.agents.ai')}</Text>
                    </Badge>
                    <Text size="T300">
                      {phone
                        ? phone.labels.agentCompleted(report.agent.name)
                        : t('Phone.agent.completed', { agent: report.agent.name })}
                    </Text>
                  </Box>
                  <Text size="T200" priority="300">
                    {PROVIDER_NAMES[report.provider]} · {report.model}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
      [MessageEvent.RoomMessage]: (mEventId, mEvent, item, timelineSet, collapse) => {
        const reactionRelations = getEventReactions(timelineSet, mEventId);
        const reactions = reactionRelations && reactionRelations.getSortedAnnotationsByKey();
        const hasReactions = reactions && reactions.length > 0;
        const replyEventId = getShownReplyId(mEvent);
        const threadRootId = thread ? undefined : mEvent.threadRootId;
        const highlighted = focusItem?.index === item && focusItem.highlight;

        const senderId = mEvent.getSender() ?? '';
        const senderDisplayName =
          getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId;

        const renderRow = (agentLabel: string | undefined) => {
          const editedEvent = getEditedEvent(mEventId, mEvent, timelineSet);
          const getContent = (() =>
            editedEvent?.getContent()['m.new_content'] ??
            mEvent.getContent()) as GetContentCallback;
          return (
            <Message
              key={rowKey(mEvent)}
              data-message-item={item}
              data-message-id={mEventId}
              room={room}
              mEvent={mEvent}
              messageSpacing={messageSpacing}
              messageLayout={messageLayout}
              collapse={collapse}
              highlight={highlighted}
              edit={editId === mEventId}
              canDelete={canRedact || (canDeleteOwn && mEvent.getSender() === mx.getUserId())}
              canSendReaction={canSendReaction}
              canPinEvent={canPinEvent}
              imagePackRooms={imagePackRooms}
              relations={hasReactions ? reactionRelations : undefined}
              onUserClick={handleUserClick}
              onUsernameClick={handleUsernameClick}
              onReplyClick={handleReplyClick}
              onPhoneActions={phone ? openPhoneActions : undefined}
              phoneSelected={phone ? phoneActionsEvent === mEvent : undefined}
              onReactionToggle={handleReactionToggle}
              onEditId={handleEdit}
              reply={
                replyEventId && (
                  <Reply
                    room={room}
                    timelineSet={timelineSet}
                    replyEventId={replyEventId}
                    threadRootId={getReplyThreadRootId(replyEventId, threadRootId)}
                    onThreadClick={handleOpenThreadClick}
                    onClick={handleOpenReply}
                    getMemberPowerTag={getMemberPowerTag}
                    accessibleTagColors={accessiblePowerTagColors}
                    legacyUsernameColor={!roleNameColors || direct}
                  />
                )
              }
              reactions={
                reactionRelations && (
                  <Reactions
                    style={{ marginTop: config.space.S200 }}
                    room={room}
                    relations={reactionRelations}
                    mEventId={mEventId}
                    canSendReaction={canSendReaction}
                    onReactionToggle={handleReactionToggle}
                    ViewerSheet={phone?.ReactionSheet}
                  />
                )
              }
              hideReadReceipts={hideActivity}
              showDeveloperTools={showDeveloperTools}
              memberPowerTag={getMemberPowerTag(senderId)}
              accessibleTagColors={accessiblePowerTagColors}
              legacyUsernameColor={!roleNameColors || direct}
              hour24Clock={hour24Clock}
              threadSummary={renderThreadSummary(mEventId)}
              dateFormatString={dateFormatString}
              agentLabel={agentLabel}
            >
              {mEvent.isRedacted() ? (
                <RedactedContent reason={mEvent.getUnsigned().redacted_because?.content.reason} />
              ) : (
                <>
                  {renderAgentContent(mEvent, getContent) ?? (
                    <RenderMessageContent
                      displayName={senderDisplayName}
                      msgType={mEvent.getContent().msgtype ?? ''}
                      ts={mEvent.getTs()}
                      edited={!!editedEvent}
                      getContent={getContent}
                      mediaAutoLoad={mediaAutoLoad}
                      urlPreview={showUrlPreview && !getWorkNotice(mEvent, getContent)}
                      htmlReactParserOptions={htmlReactParserOptions}
                      linkifyOpts={linkifyOpts}
                      outlineAttachment={messageLayout === MessageLayout.Bubble}
                    />
                  )}
                  {renderWorkNoticeBelow(mEvent, getContent)}
                  {renderAgentActions(mEvent, getContent)}
                </>
              )}
            </Message>
          );
        };

        // An agent's message in an encrypted room: its report and edits are decrypted after
        // this row renders, so it renders again when they are.
        if (mEvent.isEncrypted() && isRoomAgent(senderId)) {
          return (
            <WithAgentReport
              key={rowKey(mEvent)}
              answer={mEvent}
              timelineSet={timelineSet}
              agents={roomAgents}
            >
              {renderRow}
            </WithAgentReport>
          );
        }
        const agentReport = findAgentReportForAnswer(mEvent, timelineSet, roomAgents);
        return renderRow(
          agentReport && `${PROVIDER_NAMES[agentReport.provider]} · ${agentReport.model}`
        );
      },
      [MessageEvent.RoomMessageEncrypted]: (mEventId, mEvent, item, timelineSet, collapse) => {
        const reactionRelations = getEventReactions(timelineSet, mEventId);
        const reactions = reactionRelations && reactionRelations.getSortedAnnotationsByKey();
        const hasReactions = reactions && reactions.length > 0;
        const replyEventId = getShownReplyId(mEvent);
        const threadRootId = thread ? undefined : mEvent.threadRootId;
        const highlighted = focusItem?.index === item && focusItem.highlight;

        const renderRow = (encryptedAgentLabel: string | undefined) => (
          <Message
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            messageSpacing={messageSpacing}
            messageLayout={messageLayout}
            collapse={collapse}
            highlight={highlighted}
            edit={editId === mEventId}
            canDelete={canRedact || (canDeleteOwn && mEvent.getSender() === mx.getUserId())}
            canSendReaction={canSendReaction}
            canPinEvent={canPinEvent}
            imagePackRooms={imagePackRooms}
            relations={hasReactions ? reactionRelations : undefined}
            onUserClick={handleUserClick}
            onUsernameClick={handleUsernameClick}
            onReplyClick={handleReplyClick}
            onPhoneActions={phone ? openPhoneActions : undefined}
            phoneSelected={phone ? phoneActionsEvent === mEvent : undefined}
            onReactionToggle={handleReactionToggle}
            onEditId={handleEdit}
            reply={
              replyEventId && (
                <Reply
                  room={room}
                  timelineSet={timelineSet}
                  replyEventId={replyEventId}
                  threadRootId={getReplyThreadRootId(replyEventId, threadRootId)}
                  onThreadClick={handleOpenThreadClick}
                  onClick={handleOpenReply}
                  getMemberPowerTag={getMemberPowerTag}
                  accessibleTagColors={accessiblePowerTagColors}
                  legacyUsernameColor={!roleNameColors || direct}
                />
              )
            }
            reactions={
              reactionRelations && (
                <Reactions
                  style={{ marginTop: config.space.S200 }}
                  room={room}
                  relations={reactionRelations}
                  mEventId={mEventId}
                  canSendReaction={canSendReaction}
                  onReactionToggle={handleReactionToggle}
                  ViewerSheet={phone?.ReactionSheet}
                />
              )
            }
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
            memberPowerTag={getMemberPowerTag(mEvent.getSender() ?? '')}
            accessibleTagColors={accessiblePowerTagColors}
            legacyUsernameColor={!roleNameColors || direct}
            hour24Clock={hour24Clock}
            threadSummary={renderThreadSummary(mEventId)}
            dateFormatString={dateFormatString}
            agentLabel={encryptedAgentLabel}
          >
            <EncryptedContent mEvent={mEvent}>
              {() => {
                if (mEvent.isRedacted()) return <RedactedContent />;
                if (mEvent.getType() === MessageEvent.Sticker)
                  return (
                    <MSticker
                      content={mEvent.getContent()}
                      renderImageContent={(props) => (
                        <ImageContent
                          {...props}
                          autoPlay={mediaAutoLoad}
                          renderImage={(p) => <Image {...p} loading="lazy" />}
                          renderViewer={(p) => <ImageViewer {...p} />}
                        />
                      )}
                    />
                  );
                // A failed decryption has the type of a message here, and content that says so.
                if (
                  mEvent.getType() === MessageEvent.RoomMessage ||
                  isPollStartType(mEvent.getType())
                ) {
                  const editedEvent = getEditedEvent(mEventId, mEvent, timelineSet);
                  const getContent = (() =>
                    editedEvent?.getContent()['m.new_content'] ??
                    mEvent.getContent()) as GetContentCallback;

                  const senderId = mEvent.getSender() ?? '';
                  const senderDisplayName =
                    getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId;
                  return (
                    <>
                      {renderAgentContent(mEvent, getContent) ?? (
                        <RenderMessageContent
                          displayName={senderDisplayName}
                          msgType={mEvent.getContent().msgtype ?? ''}
                          ts={mEvent.getTs()}
                          edited={!!editedEvent}
                          getContent={getContent}
                          mediaAutoLoad={mediaAutoLoad}
                          urlPreview={showUrlPreview && !getWorkNotice(mEvent, getContent)}
                          htmlReactParserOptions={htmlReactParserOptions}
                          linkifyOpts={linkifyOpts}
                          outlineAttachment={messageLayout === MessageLayout.Bubble}
                        />
                      )}
                      {renderWorkNoticeBelow(mEvent, getContent)}
                      {renderAgentActions(mEvent, getContent)}
                    </>
                  );
                }
                if (mEvent.getType() === MessageEvent.RoomMessageEncrypted)
                  return (
                    <Text>
                      <MessageNotDecryptedContent />
                    </Text>
                  );
                return (
                  <Text>
                    <MessageUnsupportedContent />
                  </Text>
                );
              }}
            </EncryptedContent>
          </Message>
        );

        // Once decrypted, an agent's answer in an encrypted room carries its report too.
        if (!isRoomAgent(mEvent.getSender())) {
          return (
            <UnlessHiddenAgentEvent key={rowKey(mEvent)} event={mEvent}>
              {() => {
                if (inMyDay(mEvent)) return null;
                return POLL_END_TYPES.includes(mEvent.getType())
                  ? renderPollEnd(mEventId, mEvent, item)
                  : renderRow(undefined);
              }}
            </UnlessHiddenAgentEvent>
          );
        }
        return (
          <WithAgentReport
            key={rowKey(mEvent)}
            answer={mEvent}
            timelineSet={timelineSet}
            agents={roomAgents}
          >
            {/* Decrypted into a report: not a row. */}
            {(label: string | undefined) => (isHiddenAgentEvent(mEvent) ? null : renderRow(label))}
          </WithAgentReport>
        );
      },
      [POLL_END_TYPES[0]]: renderPollEnd,
      [POLL_END_TYPES[1]]: renderPollEnd,
      [MessageEvent.Sticker]: (mEventId, mEvent, item, timelineSet, collapse) => {
        const reactionRelations = getEventReactions(timelineSet, mEventId);
        const reactions = reactionRelations && reactionRelations.getSortedAnnotationsByKey();
        const hasReactions = reactions && reactions.length > 0;
        const highlighted = focusItem?.index === item && focusItem.highlight;

        return (
          <Message
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            messageSpacing={messageSpacing}
            messageLayout={messageLayout}
            collapse={collapse}
            highlight={highlighted}
            canDelete={canRedact || (canDeleteOwn && mEvent.getSender() === mx.getUserId())}
            canSendReaction={canSendReaction}
            canPinEvent={canPinEvent}
            imagePackRooms={imagePackRooms}
            relations={hasReactions ? reactionRelations : undefined}
            onUserClick={handleUserClick}
            onUsernameClick={handleUsernameClick}
            onReplyClick={handleReplyClick}
            onPhoneActions={phone ? openPhoneActions : undefined}
            phoneSelected={phone ? phoneActionsEvent === mEvent : undefined}
            onReactionToggle={handleReactionToggle}
            reactions={
              reactionRelations && (
                <Reactions
                  style={{ marginTop: config.space.S200 }}
                  room={room}
                  relations={reactionRelations}
                  mEventId={mEventId}
                  canSendReaction={canSendReaction}
                  onReactionToggle={handleReactionToggle}
                  ViewerSheet={phone?.ReactionSheet}
                />
              )
            }
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
            memberPowerTag={getMemberPowerTag(mEvent.getSender() ?? '')}
            accessibleTagColors={accessiblePowerTagColors}
            legacyUsernameColor={!roleNameColors || direct}
            hour24Clock={hour24Clock}
            threadSummary={renderThreadSummary(mEventId)}
            dateFormatString={dateFormatString}
          >
            {mEvent.isRedacted() ? (
              <RedactedContent reason={mEvent.getUnsigned().redacted_because?.content.reason} />
            ) : (
              <MSticker
                content={mEvent.getContent()}
                renderImageContent={(props) => (
                  <ImageContent
                    {...props}
                    autoPlay={mediaAutoLoad}
                    renderImage={(p) => <Image {...p} loading="lazy" />}
                    renderViewer={(p) => <ImageViewer {...p} />}
                  />
                )}
              />
            )}
          </Message>
        );
      },
      [StateEvent.RoomMember]: (mEventId, mEvent, item) => {
        const membershipChanged = isMembershipChanged(mEvent);
        if (membershipChanged && hideMembershipEvents) return null;
        if (!membershipChanged && hideNickAvatarEvents) return null;

        const highlighted = focusItem?.index === item && focusItem.highlight;
        const parsed = parseMemberEvent(mEvent);

        const timeJSX = (
          <Time
            ts={mEvent.getTs()}
            compact={messageLayout === MessageLayout.Compact}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        );

        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={highlighted}
            messageSpacing={messageSpacing}
            canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={timeJSX}
              iconSrc={parsed.icon}
              content={
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T300" priority="300">
                    {parsed.body}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
      [StateEvent.RoomName]: (mEventId, mEvent, item) => {
        if (notes) return null;
        const highlighted = focusItem?.index === item && focusItem.highlight;
        const senderId = mEvent.getSender() ?? '';
        const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

        const timeJSX = (
          <Time
            ts={mEvent.getTs()}
            compact={messageLayout === MessageLayout.Compact}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        );

        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={highlighted}
            messageSpacing={messageSpacing}
            canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={timeJSX}
              iconSrc={Icons.Hash}
              content={
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T300" priority="300">
                    {fillSlots(t('Room.timeline.name_changed', { user: slot('user') }), {
                      user: <b>{senderName}</b>,
                    })}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
      [StateEvent.RoomTopic]: (mEventId, mEvent, item) => {
        const highlighted = focusItem?.index === item && focusItem.highlight;
        const senderId = mEvent.getSender() ?? '';
        const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

        const timeJSX = (
          <Time
            ts={mEvent.getTs()}
            compact={messageLayout === MessageLayout.Compact}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        );

        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={highlighted}
            messageSpacing={messageSpacing}
            canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={timeJSX}
              iconSrc={Icons.Hash}
              content={
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T300" priority="300">
                    {fillSlots(t('Room.timeline.topic_changed', { user: slot('user') }), {
                      user: <b>{senderName}</b>,
                    })}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
      [StateEvent.RoomAvatar]: (mEventId, mEvent, item) => {
        const highlighted = focusItem?.index === item && focusItem.highlight;
        const senderId = mEvent.getSender() ?? '';
        const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

        const timeJSX = (
          <Time
            ts={mEvent.getTs()}
            compact={messageLayout === MessageLayout.Compact}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        );

        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={highlighted}
            messageSpacing={messageSpacing}
            canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={timeJSX}
              iconSrc={Icons.Hash}
              content={
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T300" priority="300">
                    {fillSlots(t('Room.timeline.avatar_changed', { user: slot('user') }), {
                      user: <b>{senderName}</b>,
                    })}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
      [StateEvent.GroupCallMemberPrefix]: (mEventId, mEvent, item) => {
        const highlighted = focusItem?.index === item && focusItem.highlight;
        const senderId = mEvent.getSender() ?? '';
        const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

        const content = mEvent.getContent();
        const prevContent = mEvent.getPrevContent();

        const callJoined = content.application;
        if (callJoined && 'application' in prevContent) {
          return null;
        }

        const timeJSX = (
          <Time
            ts={mEvent.getTs()}
            compact={messageLayout === MessageLayout.Compact}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        );

        return (
          <Event
            key={rowKey(mEvent)}
            data-message-item={item}
            data-message-id={mEventId}
            room={room}
            mEvent={mEvent}
            highlight={highlighted}
            messageSpacing={messageSpacing}
            canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
            hideReadReceipts={hideActivity}
            showDeveloperTools={showDeveloperTools}
          >
            <EventContent
              messageLayout={messageLayout}
              time={timeJSX}
              iconSrc={callJoined ? Icons.Phone : Icons.PhoneDown}
              content={
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T300" priority="300">
                    {fillSlots(
                      callJoined
                        ? t('Room.timeline.call_joined', { user: slot('user') })
                        : t('Room.timeline.call_left', { user: slot('user') }),
                      { user: <b>{senderName}</b> }
                    )}
                  </Text>
                </Box>
              }
            />
          </Event>
        );
      },
    },
    (mEventId, mEvent, item) => {
      if (!showHiddenEvents) return null;
      const highlighted = focusItem?.index === item && focusItem.highlight;
      const senderId = mEvent.getSender() ?? '';
      const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

      const timeJSX = (
        <Time
          ts={mEvent.getTs()}
          compact={messageLayout === MessageLayout.Compact}
          hour24Clock={hour24Clock}
          dateFormatString={dateFormatString}
        />
      );

      return (
        <Event
          key={rowKey(mEvent)}
          data-message-item={item}
          data-message-id={mEventId}
          room={room}
          mEvent={mEvent}
          highlight={highlighted}
          messageSpacing={messageSpacing}
          canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
          hideReadReceipts={hideActivity}
          showDeveloperTools={showDeveloperTools}
        >
          <EventContent
            messageLayout={messageLayout}
            time={timeJSX}
            iconSrc={Icons.Code}
            content={
              <Box direction="Column" style={{ minWidth: 0 }}>
                <Text size="T300" priority="300">
                  <b>{senderName}</b>
                  {' sent '}
                  <code className={customHtmlCss.Code}>{mEvent.getType()}</code>
                  {' state event'}
                </Text>
              </Box>
            }
          />
        </Event>
      );
    },
    (mEventId, mEvent, item) => {
      if (!showHiddenEvents) return null;
      if (Object.keys(mEvent.getContent()).length === 0) return null;
      if (mEvent.getRelation()) return null;
      if (mEvent.isRedaction()) return null;

      const highlighted = focusItem?.index === item && focusItem.highlight;
      const senderId = mEvent.getSender() ?? '';
      const senderName = getMemberDisplayName(room, senderId) || getMxIdLocalPart(senderId);

      const timeJSX = (
        <Time
          ts={mEvent.getTs()}
          compact={messageLayout === MessageLayout.Compact}
          hour24Clock={hour24Clock}
          dateFormatString={dateFormatString}
        />
      );

      return (
        <Event
          key={rowKey(mEvent)}
          data-message-item={item}
          data-message-id={mEventId}
          room={room}
          mEvent={mEvent}
          highlight={highlighted}
          messageSpacing={messageSpacing}
          canDelete={canRedact || mEvent.getSender() === mx.getUserId()}
          hideReadReceipts={hideActivity}
          showDeveloperTools={showDeveloperTools}
        >
          <EventContent
            messageLayout={messageLayout}
            time={timeJSX}
            iconSrc={Icons.Code}
            content={
              <Box direction="Column" style={{ minWidth: 0 }}>
                <Text size="T300" priority="300">
                  <b>{senderName}</b>
                  {' sent '}
                  <code className={customHtmlCss.Code}>{mEvent.getType()}</code>
                  {' event'}
                </Text>
              </Box>
            }
          />
        </Event>
      );
    }
  );

  const renderThreadRoot = () => {
    const rootEvent = thread?.rootEvent ?? (thread ? room.findEventById(thread.id) : undefined);
    const rootId = rootEvent?.getId();
    if (!thread || !rootEvent || !rootId) return null;
    const replyCount = thread.length;
    return (
      <>
        {renderMatrixEvent(
          getRowEventType(rootEvent),
          typeof rootEvent.getStateKey() === 'string',
          rootId,
          rootEvent,
          -1,
          room.getUnfilteredTimelineSet(),
          false
        )}
        <TimelineMark label={t('Phone.thread.replies', { count: replyCount })} />
      </>
    );
  };

  let prevEvent: MatrixEvent | undefined;
  let isPrevRendered = false;
  let newDivider = false;
  let dayDivider = false;
  // What each rendered row is, in order, for folding runs of membership events.
  const rows: Array<
    TimelineRow & { item: number; mEvent: MatrixEvent; row: ReactNode; dividers: ReactNode }
  > = [];
  const eventRenderer = (item: number) => {
    const [eventTimeline, baseIndex] = getTimelineAndBaseIndex(timeline.linkedTimelines, item);
    if (!eventTimeline) return null;
    const timelineSet = eventTimeline?.getTimelineSet();
    const mEvent = getTimelineEvent(eventTimeline, getTimelineRelativeIndex(item, baseIndex));
    const mEventId = mEvent?.getId();

    if (!mEvent || !mEventId) return null;

    const eventSender = mEvent.getSender();
    if (eventSender && ignoredUsersSet.has(eventSender)) {
      return null;
    }
    if (mEvent.isRedacted() && !showHiddenEvents) {
      return null;
    }
    // The thread panel shows its root above the replies, not inside them.
    if (thread && mEventId === thread.id) {
      return null;
    }

    if (!newDivider && readUptoEventIdRef.current) {
      newDivider = prevEvent?.getId() === readUptoEventIdRef.current;
    }
    if (!dayDivider) {
      // Phones also date the first message shown, as chat apps do; a thread has its root above.
      dayDivider = prevEvent ? !inSameDay(prevEvent.getTs(), mEvent.getTs()) : !!phone && !thread;
    }

    const collapsed =
      isPrevRendered &&
      !dayDivider &&
      (!newDivider || eventSender === mx.getUserId()) &&
      prevEvent !== undefined &&
      prevEvent.getSender() === eventSender &&
      prevEvent.getType() === mEvent.getType() &&
      minuteDifference(prevEvent.getTs(), mEvent.getTs()) < 5;

    const eventJSX =
      reactionOrEditEvent(mEvent) || inMyDay(mEvent)
        ? null
        : renderMatrixEvent(
            getRowEventType(mEvent),
            typeof mEvent.getStateKey() === 'string',
            mEventId,
            mEvent,
            item,
            timelineSet,
            collapsed
          );
    prevEvent = mEvent;
    isPrevRendered = !!eventJSX;
    const row = {
      item,
      mEvent,
      member: mEvent.getType() === StateEvent.RoomMember && isMembershipChanged(mEvent),
      shown: !!eventJSX,
      divider: false,
      dividers: undefined as ReactNode,
      row: eventJSX,
    };
    rows.push(row);

    const dayLabel = (ts: number): string => {
      if (today(ts)) return t('Room.timeline.today');
      if (yesterday(ts)) return t('Room.timeline.yesterday');
      return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(ts);
    };
    const newMark = newDivider && !!eventJSX && eventSender !== mx.getUserId();
    const dayMark = dayDivider && !!eventJSX;

    if (newMark || dayMark) {
      if (newMark) newDivider = false;
      if (dayMark) dayDivider = false;
      row.divider = true;
      const markJSX = (
        <>
          <TimelineMark
            label={dayMark ? dayLabel(mEvent.getTs()) : undefined}
            isDay={dayMark}
            unread={newMark ? t('Room.timeline.new_messages') : undefined}
          />
          {newMark && readUptoEventIdRef.current && (
            <MissedOffer room={room} since={readUptoEventIdRef.current} />
          )}
        </>
      );
      row.dividers = markJSX;

      return (
        <React.Fragment key={rowKey(mEvent)}>
          {markJSX}
          {eventJSX}
        </React.Fragment>
      );
    }

    return eventJSX;
  };

  /** The timeline's rows, with each run of membership events folded into one line. */
  const renderItems = (): ReactNode[] => {
    // An item that renders nothing leaves no entry in `rows`, so match them by item.
    const nodes = new Map(getItems().map((item) => [item, eventRenderer(item)]));
    findMembershipRuns(rows).forEach((indexes) => {
      const run = indexes.map((index) => rows[index]);
      const events = run.map(({ mEvent }) => mEvent);
      const ids = events.flatMap((mEvent) => mEvent.getId() ?? []);
      const open = ids.some((id) => openMembershipRuns.has(id));
      const [first] = run;
      const last = events[events.length - 1];
      const summary = (
        <React.Fragment key={`run-${rowKey(events[0])}`}>
          {first.dividers}
          <MessageBase
            className={messageCss.MessageBase}
            space={messageSpacing}
            // Stands in for its events when the paginator looks for them.
            data-message-item={open ? undefined : first.item}
            data-membership-run=""
          >
            <EventContent
              messageLayout={messageLayout}
              time={
                <Time
                  ts={last.getTs()}
                  compact={messageLayout === MessageLayout.Compact}
                  hour24Clock={hour24Clock}
                  dateFormatString={dateFormatString}
                />
              }
              iconSrc={Icons.User}
              content={
                <MembershipSummary
                  room={room}
                  events={events}
                  open={open}
                  onToggle={() =>
                    setOpenMembershipRuns((current) => {
                      const next = new Set(current);
                      if (open) ids.forEach((id) => next.delete(id));
                      else ids.forEach((id) => next.add(id));
                      return next;
                    })
                  }
                />
              }
            />
          </MessageBase>
          {/* The first event's own node would repeat its dividers. */}
          {open && first.row}
        </React.Fragment>
      );
      run.forEach(({ item }, index) => {
        if (index === 0) nodes.set(item, summary);
        else if (!open) nodes.set(item, null);
      });
    });
    return Array.from(nodes.values());
  };

  return (
    <Box
      grow="Yes"
      className={phone ? css.PhoneTimeline : undefined}
      style={{ position: 'relative' }}
    >
      {phone?.renderMessageActions({
        room,
        mEvent: phoneActionsEvent,
        onClose: closePhoneActions,
        canRedact,
        canDeleteOwn,
        canSendReaction,
        canPinEvent,
        onReply: replyTo,
        onReplyInThread: !thread && onOpenThread ? (id) => onOpenThread(id, true) : undefined,
        onEdit: handleEdit,
        onReactionToggle: handleReactionToggle,
      })}
      {unreadInfo?.readUptoEventId && !unreadInfo?.inLiveTimeline && (
        <TimelineFloat position="Top">
          <Chip
            variant="Primary"
            radii="Pill"
            outlined
            before={<Icon size="50" src={Icons.MessageUnread} />}
            onClick={handleJumpToUnread}
          >
            <Text size="L400">{t('Room.timeline.jump_unread')}</Text>
          </Chip>

          <Chip
            variant="SurfaceVariant"
            radii="Pill"
            outlined
            before={<Icon size="50" src={Icons.CheckTwice} />}
            onClick={handleMarkAsRead}
          >
            <Text size="L400">{t('Room.timeline.mark_read')}</Text>
          </Chip>
        </TimelineFloat>
      )}
      <Scroll
        ref={scrollRef}
        visibility="Hover"
        // Phones: no bounce or glow at the ends of the timeline (the app, not a web page).
        style={phone ? { overscrollBehavior: 'none' } : undefined}
        data-timeline-scroll=""
      >
        <Box
          className={TimelineColumn}
          direction="Column"
          justifyContent="End"
          style={{ minHeight: '100%', padding: `${config.space.S600} 0` }}
        >
          {thread && !canPaginateBack && rangeAtStart && renderThreadRoot()}
          {!thread &&
            !canPaginateBack &&
            rangeAtStart &&
            getItems().length > 0 &&
            phone?.renderIntro(room)}
          {!phone && !thread && !canPaginateBack && rangeAtStart && getItems().length > 0 && (
            <div
              style={{
                padding: `${config.space.S700} ${config.space.S400} ${config.space.S500} ${
                  messageLayout === MessageLayout.Compact ? config.space.S400 : toRem(64)
                }`,
              }}
            >
              <RoomIntro room={room} />
            </div>
          )}
          {(canPaginateBack || !rangeAtStart) &&
            (messageLayout === MessageLayout.Compact ? (
              <>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase ref={observeBackAnchor}>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
              </>
            ) : (
              <>
                <MessageBase>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase ref={observeBackAnchor}>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
              </>
            ))}

          {renderItems()}

          {(!liveTimelineLinked || !rangeAtEnd) &&
            (messageLayout === MessageLayout.Compact ? (
              <>
                <MessageBase ref={observeFrontAnchor}>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <CompactPlaceholder key={getItems().length} />
                </MessageBase>
              </>
            ) : (
              <>
                <MessageBase ref={observeFrontAnchor}>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
                <MessageBase>
                  <DefaultPlaceholder key={getItems().length} />
                </MessageBase>
              </>
            ))}
          <span ref={atBottomAnchorRef} />
        </Box>
      </Scroll>
      {phone && swipeToReply && <SwipeToReply scrollRef={scrollRef} onReply={replyTo} />}
      {!atBottom && phone && (
        <button
          type="button"
          className={css.PhoneJumpLatest}
          aria-label={phone.labels.jumpToLatest}
          title={phone.labels.jumpToLatest}
          onClick={handleJumpToLatest}
        >
          <Icon size="200" src={Icons.ArrowBottom} />
        </button>
      )}
      {!atBottom && !phone && (
        <TimelineFloat position="Bottom">
          <Chip
            variant="SurfaceVariant"
            radii="Pill"
            outlined
            before={<Icon size="50" src={Icons.ArrowBottom} />}
            onClick={handleJumpToLatest}
          >
            <Text size="L400">{t('Room.timeline.jump_latest')}</Text>
          </Chip>
        </TimelineFloat>
      )}
    </Box>
  );
}

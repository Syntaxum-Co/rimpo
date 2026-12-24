import { useTranslation } from 'react-i18next';
import React, {
  ComponentType,
  KeyboardEventHandler,
  ReactNode,
  RefObject,
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { useAtom, useAtomValue } from 'jotai';
import { isKeyHotkey } from 'is-hotkey';
import { EventType, IContent, MsgType, RelationType, Room } from 'matrix-js-sdk';
import { ReactEditor } from 'slate-react';
import { Editor, Transforms } from 'slate';
import {
  Box,
  Checkbox,
  Dialog,
  Icon,
  IconButton,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  PopOut,
  Scroll,
  Text,
  config,
  toRem,
} from 'folds';
import { Icons } from '../../icons';

import { useIsNotes } from '../notes/useNotes';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import {
  CustomEditor,
  SelectionToolbar,
  Toolbar,
  toMatrixCustomHTML,
  toPlainText,
  AUTOCOMPLETE_PREFIXES,
  AutocompletePrefix,
  AutocompleteQuery,
  getAutocompleteQuery,
  getPrevWordRange,
  resetEditor,
  RoomMentionAutocomplete,
  UserMentionAutocomplete,
  EmoticonAutocomplete,
  createEmoticonElement,
  createMentionElement,
  moveCursor,
  resetEditorHistory,
  customHtmlEqualsPlainText,
  trimCustomHtml,
  isEmptyEditor,
  plainToEditorInput,
  getBeginCommand,
  trimCommand,
  getMentions,
} from '../../components/editor';
import { EmojiBoard, EmojiBoardTab } from '../../components/emoji-board';
import { UseStateProvider } from '../../components/UseStateProvider';
import {
  TUploadContent,
  encryptFile,
  getImageInfo,
  getMxIdLocalPart,
  mxcUrlToHttp,
} from '../../utils/matrix';
import { useTypingStatusUpdater } from '../../hooks/useTypingStatusUpdater';
import { useFilePicker } from '../../hooks/useFilePicker';
import { useFilePasteHandler } from '../../hooks/useFilePasteHandler';
import { useFileDropZone } from '../../hooks/useFileDrop';
import {
  TUploadItem,
  TUploadMetadata,
  roomIdToReplyDraftAtomFamily,
  getComposerDraftKey,
  roomIdToUploadItemsAtomFamily,
  roomUploadAtomFamily,
} from '../../state/room/roomInputDrafts';
import { UploadCardRenderer } from '../../components/upload-card';
import {
  UploadBoard,
  UploadBoardContent,
  UploadBoardHeader,
  UploadBoardImperativeHandlers,
} from '../../components/upload-board';
import {
  Upload,
  UploadStatus,
  UploadSuccess,
  createUploadFamilyObserverAtom,
} from '../../state/upload';
import { getImageUrlBlob, loadImageElement } from '../../utils/dom';
import { incomingDraftAtom } from '../../state/room/incomingDraft';
import { safeFile } from '../../utils/mimeTypes';
import { fulfilledPromiseSettledResult } from '../../utils/common';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import {
  getAudioMsgContent,
  getFileMsgContent,
  getImageMsgContent,
  getVideoMsgContent,
} from './msgContent';
import { getMemberDisplayName, getMentionContent, trimReplyFromBody } from '../../utils/room';
import { CommandAutocomplete } from './CommandAutocomplete';
import { Command, SHRUG, TABLEFLIP, UNFLIP, useCommands } from '../../hooks/useCommands';
import { mobileOrTablet } from '../../utils/user-agent';
import { useEnterForNewline } from '../../hooks/useEnterForNewline';
import { useElementSizeObserver } from '../../hooks/useElementSizeObserver';
import { ReplyLayout, ThreadIndicator } from '../../components/message';
import { roomToParentsAtom } from '../../state/room/roomToParents';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useImagePackRooms } from '../../hooks/useImagePackRooms';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import colorMXID from '../../../util/colorMXID';
import { useIsDirectRoom } from '../../hooks/useRoom';
import { useAccessiblePowerTagColors, useGetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useTheme } from '../../hooks/useTheme';
import { useRoomCreatorsTag } from '../../hooks/useRoomCreatorsTag';
import { usePowerLevelTags } from '../../hooks/usePowerLevelTags';
import { useComposingCheck } from '../../hooks/useComposingCheck';
import { useRoomName } from '../../hooks/useRoomMeta';
import { RoomAgentControl } from '../agents/RoomAgentControl';
import { useRoomAgentDirectory } from '../agents/RoomAgentDirectory';
import { AGENT_UI_CAPABILITIES_KEY, agentUiCapabilities } from '../agents/agentUi';
import { FileQuestionLine, useFileQuestion } from '../agents/files/FileQuestion';
import { askAboutFile } from '../agents/files/askAboutFile';
import type { RoomAgent } from '../agents/agentEvents';
import { haptic } from '../../plugins/android/ui';
import { useVoiceMessage, VoiceBar, VoiceHost, VoiceMicButton } from '../voice-message';
import { CreatePoll } from '../polls/CreatePoll';
import { buildPollStart, POLL_START_TYPES, PollDraft } from '../polls/pollContent';
import { maySendPollEvent } from '../polls/usePoll';
import * as css from './RoomInput.css';
import * as composerCss from './composer/Composer.css';
import { ComposerButton } from './composer/ComposerButton';
import { ComposerAddMenu } from './composer/ComposerAddMenu';
import type { PanelFrame } from './composer/ComposerDialog';
import { useComposerDraft } from './composer/useComposerDraft';
import { ComposerAction, useComposerExtras } from './composer/useComposerExtras';
import { IconNudge, PopIn } from '../../styles/Motion.css';

/** Opens the system file chooser, or the camera when `capture` is set. */
export type PickFiles = (accept: string, capture?: 'user' | 'environment') => void;

/** The phone composer: placeholder, attach sheet, and a send button only while there is text. */
export type PhoneComposerOptions = {
  placeholder: string;
  /** Translated names of the field's buttons, and the thread's "also send" choice. */
  labels: { emoji: string; attach: string; send: string; alsoSendToRoom?: string };
  /** Opens the attach choices; each choice calls `pick`, or `onPoll` where polls can be sent.
   * The other actions come after them. */
  onAttach: (pick: PickFiles, actions: ComposerAction[], onPoll?: () => void) => void;
  /** Holds what those actions open. */
  Sheet: PanelFrame;
  /**
   * Holds the emoji board in a bottom sheet with Emoji and Stickers tabs; system back closes
   * it.
   */
  EmojiSheet: ComponentType<{
    open: boolean;
    onClose: () => void;
    tab: EmojiBoardTab;
    onTabChange: (tab: EmojiBoardTab) => void;
    children: ReactNode;
  }>;
};

// Five lines of 15 sp text plus the field padding.
const PHONE_EDITOR_MAX_HEIGHT = '9.5rem';

interface RoomInputProps {
  editor: Editor;
  fileDropContainerRef: RefObject<HTMLElement>;
  roomId: string;
  room: Room;
  /** Sends into this thread instead of the room's main timeline. */
  threadRootId?: string;
  /** Phones only: the phone composer layout. */
  phone?: PhoneComposerOptions;
}
export const RoomInput = forwardRef<HTMLDivElement, RoomInputProps>(
  ({ editor, fileDropContainerRef, roomId, room, threadRootId, phone }, ref) => {
    const { t, i18n } = useTranslation();
    const mx = useMatrixClient();
    const hasAgents = useRoomAgentDirectory().length > 0;
    const draftKey = getComposerDraftKey(roomId, threadRootId);
    const [alsoSendToRoom, setAlsoSendToRoom] = useState(false);
    const roomName = useRoomName(room);
    const useAuthentication = useMediaAuthentication();
    const enterForNewline = useEnterForNewline();
    const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
    const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
    const [roleNameColors] = useSetting(settingsAtom, 'roleNameColors');
    const direct = useIsDirectRoom();
    const notes = useIsNotes(roomId);
    let placeholderKey = direct ? 'Desktop.room.placeholder_direct' : 'Desktop.room.placeholder';
    if (notes) placeholderKey = 'SelfChat.placeholder';
    const commands = useCommands(mx, room);
    const emojiBtnRef = useRef<HTMLButtonElement>(null);
    const roomToParents = useAtomValue(roomToParentsAtom);
    const powerLevels = usePowerLevelsContext();
    const creators = useRoomCreators(room);

    const [replyDraft, setReplyDraft] = useAtom(roomIdToReplyDraftAtomFamily(draftKey));
    const replyUserID = replyDraft?.userId;

    const powerLevelTags = usePowerLevelTags(room, powerLevels);
    const creatorsTag = useRoomCreatorsTag();
    const getMemberPowerTag = useGetMemberPowerTag(room, creators, powerLevels);
    const theme = useTheme();
    const accessibleTagColors = useAccessiblePowerTagColors(
      theme.kind,
      creatorsTag,
      powerLevelTags
    );

    const replyPowerTag = replyUserID ? getMemberPowerTag(replyUserID) : undefined;
    const replyPowerColor = replyPowerTag?.color
      ? accessibleTagColors.get(replyPowerTag.color)
      : undefined;
    const replyUsernameColor =
      !roleNameColors || direct ? colorMXID(replyUserID ?? '') : replyPowerColor;

    const [uploadBoard, setUploadBoard] = useState(true);
    const [selectedFiles, setSelectedFiles] = useAtom(roomIdToUploadItemsAtomFamily(draftKey));

    // m.thread relation; the reply fallback points at the replied event or the latest reply.
    const getThreadRelation = useCallback(
      (replyToId?: string) => {
        if (!threadRootId) return undefined;
        const latestId = room.getThread(threadRootId)?.lastReply()?.getId() ?? threadRootId;
        return {
          rel_type: RelationType.Thread,
          event_id: threadRootId,
          is_falling_back: !replyToId,
          'm.in_reply_to': { event_id: replyToId ?? latestId },
        };
      },
      [room, threadRootId]
    );
    const voice = useVoiceMessage({
      room,
      draftKey,
      phone: !!phone,
      getTarget: () => ({
        ownUserId: mx.getSafeUserId(),
        replyDraft,
        threadRootId,
        threadRelation: getThreadRelation(replyDraft?.eventId),
        alsoSendToRoom,
      }),
      onSent: () => setReplyDraft(undefined),
    });
    const uploadFamilyObserverAtom = createUploadFamilyObserverAtom(
      roomUploadAtomFamily,
      selectedFiles.map((f) => f.file)
    );
    const uploadBoardHandlers = useRef<UploadBoardImperativeHandlers>();

    const imagePackRooms: Room[] = useImagePackRooms(roomId, roomToParents);

    const [toolbar, setToolbar] = useSetting(settingsAtom, 'editorToolbar');
    const [autocompleteQuery, setAutocompleteQuery] =
      useState<AutocompleteQuery<AutocompletePrefix>>();

    const sendTypingStatus = useTypingStatusUpdater(mx, roomId);

    const handleFiles = useCallback(
      async (files: File[]) => {
        setUploadBoard(true);
        const safeFiles = files.map(safeFile);
        const fileItems: TUploadItem[] = [];

        if (room.hasEncryptionStateEvent()) {
          const encryptFiles = fulfilledPromiseSettledResult(
            await Promise.allSettled(safeFiles.map((f) => encryptFile(f)))
          );
          encryptFiles.forEach((ef) =>
            fileItems.push({
              ...ef,
              metadata: {
                markedAsSpoiler: false,
              },
            })
          );
        } else {
          safeFiles.forEach((f) =>
            fileItems.push({
              file: f,
              originalFile: f,
              encInfo: undefined,
              metadata: {
                markedAsSpoiler: false,
              },
            })
          );
        }
        setSelectedFiles({
          type: 'PUT',
          item: fileItems,
        });
      },
      [setSelectedFiles, room]
    );
    const pickFile = useFilePicker(handleFiles, true);
    const handlePaste = useFilePasteHandler(handleFiles);
    const dropZoneVisible = useFileDropZone(fileDropContainerRef, handleFiles);
    const [compact, setCompact] = useState(document.body.clientWidth < 500);
    const [hasText, setHasText] = useState(false);
    const canSend = hasText || selectedFiles.length > 0;
    const [phoneEmoji, setPhoneEmoji] = useState(false);
    const [pollOpen, setPollOpen] = useState(false);
    const closePoll = useCallback(() => setPollOpen(false), []);
    const closePhoneEmoji = useCallback(() => setPhoneEmoji(false), []);
    const [phoneEmojiTab, setPhoneEmojiTab] = useState(EmojiBoardTab.Emoji);
    const saveDraft = useComposerDraft(room, editor, draftKey);
    // As text, so that writing does not render again until the mentions change.
    const [mentioned, setMentioned] = useState('');
    const fileQuestion = useFileQuestion(room, replyDraft, mentioned.split(' '));
    const handleChange = useCallback(() => {
      setHasText(!isEmptyEditor(editor));
      setMentioned(Array.from(getMentions(mx, roomId, editor).users).join(' '));
      saveDraft();
    }, [mx, roomId, editor, saveDraft]);

    // Shared from another app, or a reply that a notification could not send: it joins what is
    // already written here, and the person sends it.
    const [incoming, setIncoming] = useAtom(incomingDraftAtom);
    useEffect(() => {
      if (!incoming || incoming.roomId !== roomId || threadRootId) return;
      setIncoming(undefined);
      if (incoming.text) {
        const text = isEmptyEditor(editor) ? incoming.text : `\n${incoming.text}`;
        Transforms.select(editor, Editor.end(editor, []));
        Transforms.insertFragment(editor, plainToEditorInput(text));
      }
      if (incoming.files?.length) handleFiles(incoming.files);
    }, [incoming, setIncoming, roomId, threadRootId, editor, handleFiles]);

    const isComposing = useComposingCheck();

    useElementSizeObserver(
      useCallback(() => fileDropContainerRef.current, [fileDropContainerRef]),
      useCallback((width) => setCompact(width < 500), [])
    );

    const handleFileMetadata = useCallback(
      (fileItem: TUploadItem, metadata: TUploadMetadata) => {
        setSelectedFiles({
          type: 'REPLACE',
          item: fileItem,
          replacement: { ...fileItem, metadata },
        });
      },
      [setSelectedFiles]
    );

    const handleRemoveUpload = useCallback(
      (upload: TUploadContent | TUploadContent[]) => {
        const uploads = Array.isArray(upload) ? upload : [upload];
        setSelectedFiles({
          type: 'DELETE',
          item: selectedFiles.filter((f) => uploads.find((u) => u === f.file)),
        });
        uploads.forEach((u) => roomUploadAtomFamily.remove(u));
      },
      [setSelectedFiles, selectedFiles]
    );

    const handleCancelUpload = (uploads: Upload[]) => {
      uploads.forEach((upload) => {
        if (upload.status === UploadStatus.Loading) {
          mx.cancelUpload(upload.promise);
        }
      });
      handleRemoveUpload(uploads.map((upload) => upload.file));
    };

    const handleSendUpload = async (uploads: UploadSuccess[]) => {
      const contentsPromises = uploads.map(async (upload) => {
        const fileItem = selectedFiles.find((f) => f.file === upload.file);
        if (!fileItem) throw new Error('Broken upload');

        if (fileItem.file.type.startsWith('image')) {
          return getImageMsgContent(mx, fileItem, upload.mxc);
        }
        if (fileItem.file.type.startsWith('video')) {
          return getVideoMsgContent(mx, fileItem, upload.mxc);
        }
        if (fileItem.file.type.startsWith('audio')) {
          return getAudioMsgContent(fileItem, upload.mxc);
        }
        return getFileMsgContent(fileItem, upload.mxc);
      });
      handleCancelUpload(uploads);
      const contents = fulfilledPromiseSettledResult(await Promise.allSettled(contentsPromises));
      contents.forEach((content) => {
        const threadRelation = getThreadRelation();
        mx.sendMessage(
          roomId,
          (threadRelation ? { ...content, 'm.relates_to': threadRelation } : content) as any
        );
      });
    };

    /** What is written, as a message. Nothing for a command that does something else. */
    const buildContent = useCallback((): IContent | undefined => {
      const commandName = getBeginCommand(editor);
      let plainText = toPlainText(editor.children, isMarkdown).trim();
      let customHtml = trimCustomHtml(
        toMatrixCustomHTML(editor.children, {
          allowTextFormatting: true,
          allowBlockMarkdown: isMarkdown,
          allowInlineMarkdown: isMarkdown,
        })
      );
      let msgType = MsgType.Text;

      if (commandName) {
        plainText = trimCommand(commandName, plainText);
        customHtml = trimCommand(commandName, customHtml);
      }
      if (commandName === Command.Me) {
        msgType = MsgType.Emote;
      } else if (commandName === Command.Notice) {
        msgType = MsgType.Notice;
      } else if (commandName === Command.Shrug) {
        plainText = `${SHRUG} ${plainText}`;
        customHtml = `${SHRUG} ${customHtml}`;
      } else if (commandName === Command.TableFlip) {
        plainText = `${TABLEFLIP} ${plainText}`;
        customHtml = `${TABLEFLIP} ${customHtml}`;
      } else if (commandName === Command.UnFlip) {
        plainText = `${UNFLIP} ${plainText}`;
        customHtml = `${UNFLIP} ${customHtml}`;
      } else if (commandName) {
        return undefined;
      }

      if (plainText === '') return undefined;

      const body = plainText;
      const formattedBody = customHtml;
      const mentionData = getMentions(mx, roomId, editor);

      const content: IContent = {
        msgtype: msgType,
        body,
      };

      if (replyDraft && replyDraft.userId !== mx.getUserId()) {
        mentionData.users.add(replyDraft.userId);
      }

      const mMentions = getMentionContent(Array.from(mentionData.users), mentionData.room);
      content['m.mentions'] = mMentions;
      // Tells the room's agents that this client draws the interfaces they build (A2UI).
      if (hasAgents) content[AGENT_UI_CAPABILITIES_KEY] = agentUiCapabilities();

      if (replyDraft || !customHtmlEqualsPlainText(formattedBody, body)) {
        content.format = 'org.matrix.custom.html';
        content.formatted_body = formattedBody;
      }
      if (threadRootId) {
        content['m.relates_to'] = getThreadRelation(replyDraft?.eventId);
      } else if (replyDraft) {
        content['m.relates_to'] = {
          'm.in_reply_to': {
            event_id: replyDraft.eventId,
          },
        };
        if (replyDraft.relation?.rel_type === RelationType.Thread) {
          content['m.relates_to'].event_id = replyDraft.relation.event_id;
          content['m.relates_to'].rel_type = RelationType.Thread;
          content['m.relates_to'].is_falling_back = false;
        }
      }
      return content;
    }, [mx, roomId, editor, replyDraft, isMarkdown, threadRootId, getThreadRelation, hasAgents]);

    /** The same, asking an agent about the file it replies to when there is one. */
    const withFileQuestion = useCallback(
      (content: IContent): IContent => {
        const asked = content.msgtype === MsgType.Text ? fileQuestion?.agent : undefined;
        return fileQuestion && asked
          ? askAboutFile(content, fileQuestion.fileId, asked, fileQuestion.agents, i18n.language)
          : content;
      },
      [fileQuestion, i18n.language]
    );

    const clearWritten = useCallback(() => {
      resetEditor(editor);
      resetEditorHistory(editor);
      setReplyDraft(undefined);
      sendTypingStatus(false);
    }, [editor, setReplyDraft, sendTypingStatus]);

    const scheduleNotes = [
      selectedFiles.length > 0 && t('Room.schedule.no_files'),
      threadRootId && alsoSendToRoom && t('Room.schedule.thread_only'),
    ].filter(Boolean);
    const extras = useComposerExtras({
      editor,
      room,
      threadRootId,
      getContent: () => {
        const content = buildContent();
        return content && withFileQuestion(content);
      },
      scheduleNote: scheduleNotes.join(' '),
      onScheduled: clearWritten,
      Sheet: phone?.Sheet,
    });
    const { showTemplates } = extras;

    const submit = useCallback(() => {
      uploadBoardHandlers.current?.handleSend();

      const content = buildContent();
      if (!content) {
        const commandName = getBeginCommand(editor);
        // These two send what comes after them, which is nothing yet.
        if (!commandName || commandName === Command.Me || commandName === Command.Notice) return;
        if (commandName === Command.Template) showTemplates();
        else {
          commands[commandName as Command]?.exe(
            trimCommand(commandName, toPlainText(editor.children, isMarkdown).trim())
          );
        }
        resetEditor(editor);
        resetEditorHistory(editor);
        sendTypingStatus(false);
        return;
      }
      mx.sendMessage(roomId, withFileQuestion(content) as any);
      if (threadRootId && alsoSendToRoom) {
        // A plain reply to the root in the main timeline, so the room sees it and can open the thread.
        mx.sendMessage(roomId, {
          ...content,
          'm.relates_to': { 'm.in_reply_to': { event_id: threadRootId } },
        } as any);
      }
      if (phone) haptic('confirm');
      clearWritten();
    }, [
      mx,
      roomId,
      editor,
      sendTypingStatus,
      isMarkdown,
      commands,
      threadRootId,
      alsoSendToRoom,
      phone,
      buildContent,
      withFileQuestion,
      clearWritten,
      showTemplates,
    ]);

    const handleKeyDown: KeyboardEventHandler = useCallback(
      (evt) => {
        if (
          (isKeyHotkey('mod+enter', evt) || (!enterForNewline && isKeyHotkey('enter', evt))) &&
          !isComposing(evt)
        ) {
          evt.preventDefault();
          submit();
        }
        if (isKeyHotkey('escape', evt)) {
          evt.preventDefault();
          if (autocompleteQuery) {
            setAutocompleteQuery(undefined);
            return;
          }
          setReplyDraft(undefined);
        }
      },
      [submit, setReplyDraft, enterForNewline, autocompleteQuery, isComposing]
    );

    const handleKeyUp: KeyboardEventHandler = useCallback(
      (evt) => {
        if (isKeyHotkey('escape', evt)) {
          evt.preventDefault();
          return;
        }

        if (!hideActivity) {
          sendTypingStatus(!isEmptyEditor(editor));
        }

        const prevWordRange = getPrevWordRange(editor);
        const query = prevWordRange
          ? getAutocompleteQuery<AutocompletePrefix>(editor, prevWordRange, AUTOCOMPLETE_PREFIXES)
          : undefined;
        setAutocompleteQuery(query);
      },
      [editor, sendTypingStatus, hideActivity]
    );

    // As typing "@" does, so the same list of people opens.
    const handleMention = () => {
      ReactEditor.focus(editor);
      const { selection } = editor;
      const before = selection && Editor.before(editor, selection, { unit: 'character' });
      const previous = before
        ? Editor.string(editor, { anchor: before, focus: selection.anchor })
        : '';
      editor.insertText(previous.trim() ? ' @' : '@');
      const range = getPrevWordRange(editor);
      setAutocompleteQuery(
        range && getAutocompleteQuery<AutocompletePrefix>(editor, range, AUTOCOMPLETE_PREFIXES)
      );
    };

    const handleAskAboutFile = (agent: RoomAgent) => {
      ReactEditor.focus(editor);
      // First, as in "@Notes what is the total?", whatever is already written.
      Transforms.select(editor, Editor.start(editor, []));
      editor.insertNode(createMentionElement(agent.matrixUserId, `@${agent.name}`, false));
      moveCursor(editor, true);
      Transforms.select(editor, Editor.end(editor, []));
    };

    const handleCloseAutocomplete = useCallback(() => {
      setAutocompleteQuery(undefined);
      ReactEditor.focus(editor);
    }, [editor]);

    const handleEmoticonSelect = (key: string, shortcode: string) => {
      editor.insertNode(createEmoticonElement(key, shortcode));
      moveCursor(editor);
    };

    // Polls are for asking others, so the conversation with oneself has none.
    const openPoll =
      !notes && maySendPollEvent(room, POLL_START_TYPES[0]) ? () => setPollOpen(true) : undefined;
    const handleSendPoll = (draft: PollDraft) => {
      const { type, content } = buildPollStart(draft);
      const threadRelation = getThreadRelation();
      // A failure shows on the message, with "Try again".
      mx.sendEvent(
        roomId,
        type as any,
        (threadRelation ? { ...content, 'm.relates_to': threadRelation } : content) as any
      ).catch(() => undefined);
    };

    const handleStickerSelect = async (mxc: string, shortcode: string, label: string) => {
      const stickerUrl = mxcUrlToHttp(mx, mxc, useAuthentication);
      if (!stickerUrl) return;

      // Measured from the fetched picture, which carries the token where no service worker does.
      const blob = await getImageUrlBlob(stickerUrl);
      const blobUrl = URL.createObjectURL(blob);
      let info;
      try {
        info = getImageInfo(await loadImageElement(blobUrl), blob);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }

      const threadRelation = getThreadRelation();
      mx.sendEvent(roomId, EventType.Sticker, {
        body: label,
        url: mxc,
        info,
        ...(threadRelation && { 'm.relates_to': threadRelation }),
      });
    };

    return (
      <div
        ref={ref}
        className={phone ? css.PhoneComposer : undefined}
        data-phone-composer={phone ? '' : undefined}
      >
        {selectedFiles.length > 0 && (
          <UploadBoard
            header={
              <UploadBoardHeader
                open={uploadBoard}
                onToggle={() => setUploadBoard(!uploadBoard)}
                uploadFamilyObserverAtom={uploadFamilyObserverAtom}
                onSend={handleSendUpload}
                imperativeHandlerRef={uploadBoardHandlers}
                onCancel={handleCancelUpload}
              />
            }
          >
            {uploadBoard && (
              <Scroll size="300" hideTrack visibility="Hover">
                <UploadBoardContent>
                  {Array.from(selectedFiles)
                    .reverse()
                    .map((fileItem, index) => (
                      <UploadCardRenderer
                        // eslint-disable-next-line react/no-array-index-key
                        key={index}
                        isEncrypted={!!fileItem.encInfo}
                        fileItem={fileItem}
                        setMetadata={handleFileMetadata}
                        onRemove={handleRemoveUpload}
                      />
                    ))}
                </UploadBoardContent>
              </Scroll>
            )}
          </UploadBoard>
        )}
        <Overlay
          open={dropZoneVisible}
          backdrop={<OverlayBackdrop />}
          style={{ pointerEvents: 'none' }}
        >
          <OverlayCenter>
            <Dialog variant="Primary">
              <Box
                direction="Column"
                justifyContent="Center"
                alignItems="Center"
                gap="500"
                style={{ padding: toRem(60) }}
              >
                <Icon size="600" src={Icons.File} />
                <Text size="H4" align="Center">
                  {t('Room.composer.drop_title', { name: roomName })}
                </Text>
                <Text align="Center">{t('Room.composer.drop_text')}</Text>
              </Box>
            </Dialog>
          </OverlayCenter>
        </Overlay>
        {autocompleteQuery?.prefix === AutocompletePrefix.RoomMention && (
          <RoomMentionAutocomplete
            roomId={roomId}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.UserMention && (
          <UserMentionAutocomplete
            room={room}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.Emoticon && (
          <EmoticonAutocomplete
            imagePackRooms={imagePackRooms}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.Command && (
          <CommandAutocomplete
            room={room}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {extras.strip}
        <div
          className={classNames(VoiceHost, phone && css.PhoneComposerRow)}
          data-phone-row={phone ? '' : undefined}
        >
          <CustomEditor
            editableName={threadRootId ? 'ThreadInput' : 'RoomInput'}
            className={phone ? css.PhoneComposerField : undefined}
            maxHeight={phone ? PHONE_EDITOR_MAX_HEIGHT : undefined}
            editor={editor}
            placeholder={
              phone?.placeholder ??
              (threadRootId
                ? t('Desktop.thread.placeholder')
                : t(placeholderKey, {
                    name: roomName,
                  }))
            }
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onPaste={handlePaste}
            top={
              <>
                {replyDraft && (
                  <div>
                    <Box
                      alignItems="Center"
                      gap="300"
                      style={{ padding: `${config.space.S200} ${config.space.S300} 0` }}
                    >
                      <IconButton
                        aria-label={t('Room.composer.cancel_reply')}
                        onClick={() => setReplyDraft(undefined)}
                        variant="SurfaceVariant"
                        size="300"
                        radii="300"
                      >
                        <Icon src={Icons.Cross} size="50" />
                      </IconButton>
                      <Box direction="Row" gap="200" alignItems="Center">
                        {!threadRootId && replyDraft.relation?.rel_type === RelationType.Thread && (
                          <ThreadIndicator />
                        )}
                        <ReplyLayout
                          userColor={replyUsernameColor}
                          username={
                            <Text size="T300" truncate>
                              <b>
                                {getMemberDisplayName(room, replyDraft.userId) ??
                                  getMxIdLocalPart(replyDraft.userId) ??
                                  replyDraft.userId}
                              </b>
                            </Text>
                          }
                        >
                          <Text size="T300" truncate>
                            {trimReplyFromBody(replyDraft.body)}
                          </Text>
                        </ReplyLayout>
                      </Box>
                    </Box>
                    {fileQuestion && (
                      <FileQuestionLine question={fileQuestion} onAsk={handleAskAboutFile} />
                    )}
                  </div>
                )}
                {phone && <SelectionToolbar />}
              </>
            }
            before={
              phone && (
                <IconButton
                  aria-label={phone.labels.emoji}
                  aria-pressed={phoneEmoji}
                  className={css.PhoneComposerIcon}
                  onClick={() => {
                    // Each opening starts on the emoji tab.
                    setPhoneEmojiTab(EmojiBoardTab.Emoji);
                    setPhoneEmoji(true);
                  }}
                  variant="SurfaceVariant"
                  size="300"
                  radii="300"
                >
                  <Icon src={Icons.Smile} filled={phoneEmoji} />
                </IconButton>
              )
            }
            after={
              phone && (
                <IconButton
                  aria-label={phone.labels.attach}
                  className={css.PhoneComposerIcon}
                  onClick={() => {
                    extras.onMenuOpen();
                    phone.onAttach(pickFile, extras.actions, openPoll);
                  }}
                  variant="SurfaceVariant"
                  size="300"
                  radii="300"
                >
                  <Icon src={Icons.Paperclip} />
                </IconButton>
              )
            }
            bottom={
              !phone && (
                <>
                  {toolbar && <Toolbar />}
                  <div className={composerCss.ComposerActions}>
                    {/* Things to add. */}
                    <ComposerAddMenu
                      onAttach={() => pickFile('*')}
                      onPoll={openPoll}
                      actions={extras.actions}
                      onOpen={extras.onMenuOpen}
                    />
                    <span className={composerCss.ComposerDivider} aria-hidden />
                    {/* Ways to write. */}
                    <UseStateProvider initial={undefined}>
                      {(emojiBoardTab: EmojiBoardTab | undefined, setEmojiBoardTab) => (
                        <PopOut
                          offset={12}
                          position="Top"
                          align="Start"
                          anchor={
                            emojiBoardTab === undefined
                              ? undefined
                              : emojiBtnRef.current?.getBoundingClientRect() ?? undefined
                          }
                          content={
                            <EmojiBoard
                              tab={emojiBoardTab}
                              onTabChange={setEmojiBoardTab}
                              imagePackRooms={imagePackRooms}
                              returnFocusOnDeactivate={false}
                              onEmojiSelect={handleEmoticonSelect}
                              onCustomEmojiSelect={handleEmoticonSelect}
                              onStickerSelect={handleStickerSelect}
                              requestClose={() => {
                                setEmojiBoardTab((tab) => {
                                  if (tab) {
                                    if (!mobileOrTablet()) ReactEditor.focus(editor);
                                    return undefined;
                                  }
                                  return tab;
                                });
                              }}
                            />
                          }
                        >
                          <ComposerButton
                            ref={emojiBtnRef}
                            icon={Icons.Smile}
                            label={t('Room.composer.emoji')}
                            active={
                              compact ? !!emojiBoardTab : emojiBoardTab === EmojiBoardTab.Emoji
                            }
                            onClick={() => setEmojiBoardTab(EmojiBoardTab.Emoji)}
                          />
                          {!compact && (
                            <ComposerButton
                              icon={Icons.Sticker}
                              label={t('Room.composer.sticker')}
                              active={emojiBoardTab === EmojiBoardTab.Sticker}
                              onClick={() => setEmojiBoardTab(EmojiBoardTab.Sticker)}
                            />
                          )}
                        </PopOut>
                      )}
                    </UseStateProvider>
                    <ComposerButton
                      icon={Icons.Mention}
                      label={t('Room.composer.mention')}
                      onClick={handleMention}
                    />
                    <ComposerButton
                      icon={Icons.Alphabet}
                      label={t('Room.composer.format')}
                      active={toolbar}
                      onClick={() => setToolbar(!toolbar)}
                    />
                    <span className={composerCss.ComposerSpace} />
                    {!hasText && <VoiceMicButton voice={voice} />}
                    {/* Who else to ask, and send. */}
                    <RoomAgentControl room={room} threadRootId={threadRootId} compact={compact} />
                    <ComposerButton
                      icon={Icons.Send}
                      className={classNames(composerCss.SendButton, canSend && IconNudge)}
                      label={t('Room.composer.send')}
                      data-ready={canSend || undefined}
                      aria-disabled={!canSend}
                      onClick={submit}
                    />
                  </div>
                </>
              )
            }
          />
          {phone && !hasText && <VoiceMicButton voice={voice} />}
          {phone && hasText && (
            <button
              type="button"
              className={classNames(css.PhoneSendButton, PopIn)}
              aria-label={phone.labels.send}
              // The field keeps focus, so the keyboard stays open.
              onMouseDown={(evt) => evt.preventDefault()}
              onClick={submit}
            >
              <Icon src={Icons.SendHorizontal} size="400" />
            </button>
          )}
          <VoiceBar voice={voice} />
        </div>
        {threadRootId && phone && (
          // Phones: a 48 dp row with a switch, the phone's way to set a choice.
          <button
            type="button"
            role="switch"
            aria-checked={alsoSendToRoom}
            className={css.PhoneAlsoSend}
            onClick={() => setAlsoSendToRoom(!alsoSendToRoom)}
          >
            <span className={css.PhoneAlsoSendLabel}>
              {phone.labels.alsoSendToRoom ?? `Also send to ${direct ? roomName : `#${roomName}`}`}
            </span>
            <span className={css.PhoneSwitch} aria-hidden />
          </button>
        )}
        {threadRootId && !phone && (
          <Box
            as="label"
            alignItems="Center"
            gap="200"
            style={{ padding: `${config.space.S200} ${config.space.S100} 0`, cursor: 'pointer' }}
          >
            <Checkbox
              checked={alsoSendToRoom}
              onClick={() => setAlsoSendToRoom(!alsoSendToRoom)}
              size="50"
              variant="Primary"
              aria-label={t('Desktop.thread.also_send', {
                room: direct ? roomName : `#${roomName}`,
              })}
            />
            <Text size="T200" priority="300">
              {t('Desktop.thread.also_send', { room: direct ? roomName : `#${roomName}` })}
            </Text>
          </Box>
        )}
        <CreatePoll open={pollOpen} phone={!!phone} onClose={closePoll} onSend={handleSendPoll} />
        {phone && (
          <phone.EmojiSheet
            open={phoneEmoji}
            onClose={closePhoneEmoji}
            tab={phoneEmojiTab}
            onTabChange={setPhoneEmojiTab}
          >
            <EmojiBoard
              tab={phoneEmojiTab}
              imagePackRooms={imagePackRooms}
              returnFocusOnDeactivate={false}
              onEmojiSelect={handleEmoticonSelect}
              onCustomEmojiSelect={handleEmoticonSelect}
              onStickerSelect={handleStickerSelect}
              requestClose={closePhoneEmoji}
              closeOnOutsideClick={false}
            />
          </phone.EmojiSheet>
        )}
        {extras.panel}
      </div>
    );
  }
);

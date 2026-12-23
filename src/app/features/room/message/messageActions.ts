import type { IconSrc } from 'folds';
import { MatrixEvent, MsgType, Room } from 'matrix-js-sdk';
import type { TFunction } from 'i18next';
import { Icons } from '../../../icons';
import { getEditedEvent, trimReplyFromBody } from '../../../utils/room';
import { taskOf } from '../../tasks/taskContent';
import { isForwardable } from '../forward/forwardContent';
import { isPollStartType, pollText } from '../../polls/pollContent';
import { getMessageFile } from './messageFile';

/** What can be done with a message, in the order every surface shows it. */
export const MESSAGE_ACTIONS = [
  'react',
  'reply',
  'reply_thread',
  'copy_text',
  'download',
  'forward',
  'save',
  'remind',
  'task',
  'find_tasks',
  'pin',
  'edit',
  'delete',
  'report',
] as const;
export type MessageAction = typeof MESSAGE_ACTIONS[number];

export const MESSAGE_ACTION_ICONS: Record<MessageAction, IconSrc> = {
  react: Icons.SmilePlus,
  reply: Icons.ReplyArrow,
  reply_thread: Icons.ThreadPlus,
  copy_text: Icons.Copy,
  download: Icons.Download,
  forward: Icons.Forward,
  save: Icons.Bookmark,
  remind: Icons.Alarm,
  task: Icons.Tasks,
  find_tasks: Icons.Bot,
  pin: Icons.Pin,
  edit: Icons.Pencil,
  delete: Icons.Delete,
  report: Icons.Flag,
};

export const getMessageActionLabels = (
  t: TFunction,
  { saved, pinned, reminder }: { saved: boolean; pinned: boolean; reminder: boolean }
): Record<MessageAction, string> => ({
  react: t('Room.action.react'),
  reply: t('Room.action.reply'),
  reply_thread: t('Room.action.reply_thread'),
  copy_text: t('Room.action.copy_text'),
  download: t('Room.media.download'),
  forward: t('Room.action.forward'),
  save: saved ? t('Room.action.unsave') : t('Room.action.save'),
  remind: reminder ? t('Reminders.change') : t('Reminders.action'),
  task: t('Tasks.create'),
  find_tasks: t('Reading.find_tasks'),
  pin: pinned ? t('Room.action.unpin') : t('Room.action.pin'),
  edit: t('Room.action.edit'),
  delete: t('Room.action.delete'),
  report: t('Room.action.report'),
});

export type MessageActionFacts = {
  own: boolean;
  redacted: boolean;
  /** The server has it, so other events can point at it. */
  sent: boolean;
  /** A reply inside a thread, which cannot start another one. */
  inThread: boolean;
  hasText: boolean;
  /** Carries a file, image, video or audio. */
  hasFile: boolean;
  forwardable: boolean;
  /** Has words that could be a task, in a room that takes messages. */
  taskable: boolean;
  /** Holds a transcript, in a room with an agent that reads one. */
  hasTranscript: boolean;
  canReact: boolean;
  canPin: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

/** The actions a message offers, in order. */
export const getMessageActions = (facts: MessageActionFacts): MessageAction[] => {
  const live = facts.sent && !facts.redacted;
  const offered: Record<MessageAction, boolean> = {
    react: live && facts.canReact,
    reply: live,
    reply_thread: live && !facts.inThread,
    copy_text: !facts.redacted && facts.hasText,
    download: live && facts.hasFile,
    forward: live && facts.forwardable,
    save: live,
    remind: live,
    task: live && facts.taskable,
    find_tasks: live && facts.hasTranscript,
    pin: live && facts.canPin,
    edit: live && facts.canEdit,
    delete: live && facts.canDelete,
    report: facts.sent && !facts.own,
  };
  return MESSAGE_ACTIONS.filter((action) => offered[action]);
};

const TEXT_TYPES: string[] = [MsgType.Text, MsgType.Notice, MsgType.Emote];

/**
 * The text a message shows, after edits and without the reply fallback. Only text messages
 * have one: media bodies are file names, and failed decryptions carry an error string.
 */
export const getMessageText = (room: Room, mEvent: MatrixEvent): string | undefined => {
  if (mEvent.isRedacted() || mEvent.isDecryptionFailure()) return undefined;
  const id = mEvent.getId();
  const edited = id ? getEditedEvent(id, mEvent, room.getUnfilteredTimelineSet()) : undefined;
  const content = edited?.getContent()['m.new_content'] ?? mEvent.getContent();
  if (isPollStartType(mEvent.getType())) return pollText(content);
  if (!TEXT_TYPES.includes(content.msgtype) || typeof content.body !== 'string') return undefined;
  return trimReplyFromBody(content.body);
};

/** The facts every surface reads from the event itself. */
export const getEventFacts = (
  room: Room,
  mEvent: MatrixEvent,
  userId: string
): Pick<
  MessageActionFacts,
  'own' | 'redacted' | 'sent' | 'inThread' | 'hasText' | 'hasFile' | 'forwardable' | 'taskable'
> => {
  const id = mEvent.getId();
  return {
    own: mEvent.getSender() === userId,
    redacted: mEvent.isRedacted(),
    // A local echo has a temporary ID until the server answers.
    sent: !!id && !id.startsWith('~'),
    inThread: mEvent.threadRootId !== undefined && mEvent.threadRootId !== id,
    hasText: !!getMessageText(room, mEvent),
    hasFile: !mEvent.isDecryptionFailure() && !!getMessageFile(mEvent.getContent()),
    forwardable: isForwardable(mEvent),
    taskable: !!getMessageText(room, mEvent) && !taskOf(mEvent) && room.maySendMessage(),
  };
};

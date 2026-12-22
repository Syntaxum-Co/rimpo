import { IContent, MatrixEvent, MsgType } from 'matrix-js-sdk';
import type { IconSrc } from 'folds';
import { Icons } from '../../../icons';

const FILE_TYPES: string[] = [MsgType.File, MsgType.Image, MsgType.Video, MsgType.Audio];
const FILE_ICONS: Record<string, IconSrc> = {
  [MsgType.Image]: Icons.Photo,
  [MsgType.Video]: Icons.VideoCamera,
  [MsgType.Audio]: Icons.VolumeHigh,
};

export const isFileEvent = (mEvent: MatrixEvent): boolean => {
  if (mEvent.isRedacted() || mEvent.getType() !== 'm.room.message') return false;
  const content = mEvent.getContent();
  // An edit repeats the file it edits.
  return !content['m.new_content'] && FILE_TYPES.includes(content.msgtype ?? '');
};

export const fileIcon = (content: IContent): IconSrc =>
  FILE_ICONS[content.msgtype ?? ''] ?? Icons.File;

/** A caption replaces the file name in `body`; `filename` still has it. */
export const fileName = (content: IContent): string | undefined => {
  const name = content.filename ?? content.body;
  return typeof name === 'string' && name.trim() ? name : undefined;
};

export const fileSize = (content: IContent): number | undefined => {
  const size = content.info?.size;
  return typeof size === 'number' && size > 0 ? size : undefined;
};

/** Adds files to a list, newest first, each once. */
export const mergeFiles = (list: MatrixEvent[], added: MatrixEvent[]): MatrixEvent[] => {
  const byId = new Map(list.map((mEvent) => [mEvent.getId(), mEvent]));
  added.filter(isFileEvent).forEach((mEvent) => byId.set(mEvent.getId(), mEvent));
  return Array.from(byId.values()).sort((a, b) => b.getTs() - a.getTs());
};

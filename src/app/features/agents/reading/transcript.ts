import type { IContent, MatrixClient, MatrixEvent, Room } from 'matrix-js-sdk';
import { decodeCsv } from '../../../components/csv-viewer/csv';
import { fetchMessageFile, getMessageFile } from '../../room/message/messageFile';
import { calendarDay } from '../../tasks/taskDates';
import type { ReadingError } from './readingApi';
import type { Transcript } from './readingAtoms';

/** What the Gateway takes. About two hours of talking. */
export const MAX_TRANSCRIPT_BYTES = 200_000;
/** A message shorter than this is one thing someone said. */
const MIN_MESSAGE = 500;
const MAX_NAME = 60;

const NAME = /\.(vtt|srt|txt|md)$/i;
const TYPES = ['text/vtt', 'application/x-subrip', 'text/plain', 'text/markdown'];
/** Some systems only know the types, others only the names. */
export const TRANSCRIPT_ACCEPT = ['.vtt', '.srt', '.txt', '.md', ...TYPES].join(',');

export class TranscriptProblem extends Error {
  constructor(readonly code: ReadingError) {
    super(code);
  }
}

/** Whether a message can hold a transcript: a text or subtitle file, or a long text. */
export const holdsTranscript = (content: IContent, text: string | undefined): boolean => {
  if (text !== undefined) return text.length >= MIN_MESSAGE;
  if (content.msgtype !== 'm.file') return false;
  const file = getMessageFile(content);
  return !!file && (NAME.test(file.name) || TYPES.includes(file.mimeType.split(';')[0]));
};

const readText = async (blob: Blob): Promise<string> => {
  if (blob.size > MAX_TRANSCRIPT_BYTES) throw new TranscriptProblem('too_long');
  // Text files come in the same encodings as CSV files do.
  const text = decodeCsv(new Uint8Array(await blob.arrayBuffer()));
  if (!text?.trim()) throw new TranscriptProblem('empty');
  return text;
};

const shortName = (name: string): string => {
  const letters = Array.from(name.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim());
  return letters.length > MAX_NAME
    ? `${letters.slice(0, MAX_NAME - 1).join('')}…`
    : letters.join('');
};

export const transcriptFromFile = (file: File): Transcript => ({
  name: shortName(file.name),
  id: `${file.name} ${file.size} ${file.lastModified}`,
  day: calendarDay(Math.min(file.lastModified || Date.now(), Date.now())),
  load: () => readText(file),
});

export const transcriptFromMessage = (
  mx: MatrixClient,
  room: Room,
  mEvent: MatrixEvent,
  text: string | undefined,
  useAuthentication: boolean
): Transcript => {
  const id = mEvent.getId() ?? '';
  const file = text === undefined ? getMessageFile(mEvent.getContent()) : undefined;
  return {
    name: shortName(file?.name ?? text ?? ''),
    id,
    day: calendarDay(mEvent.getTs()),
    source: id,
    // A message that starts a thread is in the room itself, and so is a task made from it.
    thread: mEvent.threadRootId === id ? undefined : mEvent.threadRootId,
    load: async () => {
      if (!file) return readText(new Blob([text ?? '']));
      if (mEvent.getContent().info?.size > MAX_TRANSCRIPT_BYTES) {
        throw new TranscriptProblem('too_long');
      }
      return readText(await fetchMessageFile(mx, file, useAuthentication));
    },
  };
};

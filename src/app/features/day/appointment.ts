import type { IContent } from 'matrix-js-sdk';
import { cleanTitle } from '../tasks/taskContent';
import { APPOINTMENT_KEY } from './dayMessages';

/*
 * What an appointment is about: a message in the person's own room, encrypted like the rest of it. When
 * it is lives in the account's list of appointments. The contract is docs/my-day.md.
 */
const VERSION = 1;
const MAX_ID_LENGTH = 255;

export type Appointment = {
  title: string;
  /** The room it takes place in. */
  room?: string;
};

export const appointmentContent = (
  { title, room }: Appointment,
  /** Its words for other apps: what, when and where, one on each line. */
  lines: string[]
): IContent => ({
  msgtype: 'm.text',
  body: lines.join('\n'),
  'm.mentions': {},
  [APPOINTMENT_KEY]: { version: VERSION, title: cleanTitle(title), ...(room && { room }) },
});

export const readAppointment = (content: unknown): Appointment | undefined => {
  const data = (content as Record<string, unknown> | undefined)?.[APPOINTMENT_KEY] as
    | { version?: unknown; title?: unknown; room?: unknown }
    | null
    | undefined;
  if (typeof data !== 'object' || data?.version !== VERSION) return undefined;
  const title = typeof data.title === 'string' ? cleanTitle(data.title) : '';
  if (!title) return undefined;
  const { room } = data;
  const isRoom = typeof room === 'string' && /^!\S+$/.test(room) && room.length <= MAX_ID_LENGTH;
  return { title, ...(isRoom && { room }) };
};

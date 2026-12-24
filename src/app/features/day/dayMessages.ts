import type { MatrixClient, MatrixEvent } from 'matrix-js-sdk';

/** What says that a message of the person's own room is a page of notes, or an appointment. */
export const NOTE_KEY = 'com.rimpo.note';
export const APPOINTMENT_KEY = 'com.rimpo.appointment';

/**
 * Whether a message belongs to My day, which shows it in its own way: the conversation with
 * oneself, in the same room, leaves it out. The original says so, whatever an edit left out.
 */
export const isDayMessage = (event: Pick<MatrixEvent, 'getOriginalContent'>): boolean => {
  const content = event.getOriginalContent();
  return NOTE_KEY in content || APPOINTMENT_KEY in content;
};

/** The messages the account lists as pages or appointments, known without reading them. */
export const dayMessageIds = (mx: MatrixClient): Set<unknown> =>
  new Set(
    ['com.rimpo.note_pages', 'com.rimpo.appointments'].flatMap((type) => {
      const items: unknown = mx.getAccountData(type as any)?.getContent().items;
      return Array.isArray(items) ? items.map((item) => item?.event_id) : [];
    })
  );

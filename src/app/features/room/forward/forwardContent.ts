import { EventType, IContent, MatrixEvent, Room } from 'matrix-js-sdk';
import { getEditedEvent, trimReplyFromBody, trimReplyFromFormattedBody } from '../../../utils/room';

const FORWARDABLE_TYPES: string[] = [EventType.RoomMessage, EventType.Sticker];

/** Messages and stickers. Polls, calls and state belong to their room. */
export const isForwardable = (mEvent: MatrixEvent): boolean =>
  FORWARDABLE_TYPES.includes(mEvent.getType()) &&
  !mEvent.isRedacted() &&
  !mEvent.isDecryptionFailure();

/**
 * A message's content as a new message for another room. Nothing may point back: relations
 * (reply, thread, edit) name events the new room cannot see, mentions would notify people who
 * were not addressed there, and `com.rimpo.*` keys drive agents in the original room.
 *
 * Files are not uploaded again. An encrypted attachment is an `mxc://` address plus the key and
 * hashes in `file`, and media is not tied to a room, so the same object opens the same file
 * anywhere. In a room without encryption that key travels in plain text, which the dialog says
 * before sending.
 */
export const getForwardContent = (content: IContent): IContent => {
  const isReply = !!content['m.relates_to']?.['m.in_reply_to'];
  const forwarded: IContent = {};
  Object.entries(content).forEach(([key, value]) => {
    if (key === 'm.relates_to' || key === 'm.new_content' || key.startsWith('com.rimpo.')) return;
    forwarded[key] = value;
  });
  // Older clients repeat the answered message inside the body.
  if (isReply && typeof forwarded.body === 'string') {
    forwarded.body = trimReplyFromBody(forwarded.body);
  }
  if (typeof forwarded.formatted_body === 'string') {
    forwarded.formatted_body = trimReplyFromFormattedBody(forwarded.formatted_body);
  }
  // Present but empty: tells servers that this message mentions nobody.
  forwarded['m.mentions'] = {};
  return forwarded;
};

/** What the message says now, after its edits. */
export const getLatestContent = (room: Room, mEvent: MatrixEvent): IContent => {
  const id = mEvent.getId();
  const edited = id ? getEditedEvent(id, mEvent, room.getUnfilteredTimelineSet()) : undefined;
  return {
    ...(edited?.getContent()['m.new_content'] ?? mEvent.getContent()),
    'm.relates_to': mEvent.getWireContent()['m.relates_to'],
  };
};

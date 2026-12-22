import { MatrixClient, MatrixEvent } from 'matrix-js-sdk';
import { isPollStartType, pollText } from './pollContent';

/**
 * Whether the push rules want a notification for this event. Most servers have no rule for polls
 * yet (MSC3930), so a new poll without one follows the rules of a message with its text.
 */
export const notifiesByRules = (mx: MatrixClient, mEvent: MatrixEvent): boolean => {
  const actions = mx.getPushActionsForEvent(mEvent, true);
  if (!isPollStartType(mEvent.getType()) || mEvent.getPushDetails().rule) return !!actions?.notify;
  const content = mEvent.getContent();
  const message = new MatrixEvent({
    ...mEvent.getEffectiveEvent(),
    type: 'm.room.message',
    content: { ...content, msgtype: 'm.text', body: pollText(content) ?? '' },
  });
  return !!mx.getPushActionsForEvent(message, true)?.notify;
};

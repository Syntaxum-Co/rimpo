import { MatrixClient, MatrixError, Method } from 'matrix-js-sdk';
import { holdsChange, ReminderChange, REMINDERS_EVENT, updateReminders } from './reminderList';

const ATTEMPTS = 3;

/** The list as the server has it now, which another device may just have changed. */
const readFromServer = async (mx: MatrixClient): Promise<unknown> => {
  const user = encodeURIComponent(mx.getSafeUserId());
  try {
    return await mx.http.authedRequest(Method.Get, `/user/${user}/account_data/${REMINDERS_EVENT}`);
  } catch (error) {
    if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return undefined;
    throw error;
  }
};

// Each write replaces the whole list, so they go one after another on top of the last result.
let lastWrite: Promise<unknown> = Promise.resolve();

/**
 * Sets or removes one reminder. Account data has no conditional write, so two devices may read
 * the same list and the later one drop the other's change: each checks that its own is there
 * afterwards, and makes it again on top of what it finds.
 */
export const writeReminder = (mx: MatrixClient, change: ReminderChange): Promise<void> => {
  const write = lastWrite.then(async () => {
    let content = await readFromServer(mx);
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const next = updateReminders(content, change);
      // One after another on purpose: each attempt starts from what the last one left.
      // eslint-disable-next-line no-await-in-loop
      await mx.setAccountDataRaw(REMINDERS_EVENT as any, next as any);
      // eslint-disable-next-line no-await-in-loop
      content = await readFromServer(mx);
      if (holdsChange(content, change)) return;
    }
    throw new Error('Another device keeps changing the reminders');
  });
  lastWrite = write.catch(() => undefined);
  return write;
};

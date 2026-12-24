import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { NewTask, useAddTask } from '../tasks/newTasks';
import { useSendTaskChange } from '../tasks/useTask';
import { dueWords } from './dayWords';
import { useDayToast } from './layerState';

/** Before this, saying that it is being sent would only flash. */
const SLOW_MS = 1000;

/** Makes a task from My day, and says how it went. `unseen` where its row may not be on screen. */
export const useNewTask = () => {
  const { t, i18n } = useTranslation();
  const { add, retry, discard } = useAddTask();
  const send = useSendTaskChange();
  const toast = useDayToast();

  const sendAgain = useCallback(
    async function again(
      key: string,
      task: NewTask['task'],
      first?: ReturnType<typeof retry>,
      unseen?: boolean
    ) {
      const slow = unseen
        ? window.setTimeout(() => toast(t('Message.send_status.sending')), SLOW_MS)
        : undefined;
      try {
        const sent = await (first ?? retry(key));
        if (!sent) return;
        const { room, eventId } = sent;
        const { title, due } = task;
        // Taking it back closes it: a task may already have been answered in its room.
        toast(
          due
            ? t('Day.added_for', { day: dueWords(t, i18n.language, due, Date.now()) })
            : t('Day.added'),
          () => {
            send(room, eventId, title, { done: true }).catch(() => toast(t('Tasks.failed')));
          }
        );
      } catch {
        toast(t('Message.send_status.not_sent'), () => again(key, task), t('Tasks.retry'));
      } finally {
        window.clearTimeout(slow);
      }
    },
    [t, i18n.language, retry, send, toast]
  );
  const addTask = useCallback(
    (task: NewTask['task'], roomId?: string, unseen?: boolean) => {
      const { key, sent } = add(task, roomId);
      sendAgain(key, task, sent, unseen);
    },
    [add, sendAgain]
  );
  return { addTask, sendAgain, discard };
};

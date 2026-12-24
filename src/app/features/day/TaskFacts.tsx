import React from 'react';
import classNames from 'classnames';
import { Avatar, Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { Room } from 'matrix-js-sdk';
import { Icons } from '../../icons';
import { UserAvatar } from '../../components/user-avatar';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { useMessageRow } from '../room/useMessageRow';
import { formatTime } from '../calendar/eventWords';
import { calendarDay } from '../tasks/taskDates';
import { ChoiceRow, PersonFace, RowIcon } from '../tasks/TaskForm';
import type { TaskRef } from '../tasks/taskIndex';
import { ownerName } from '../tasks/taskWords';
import { MyTask, useMyTasks } from '../tasks/useMyTasks';
import { useSendTaskChange } from '../tasks/useTask';
import { TASK_SLOTS } from './accountList';
import { useDayLayers } from './layerState';
import { changedWords, dueWords } from './dayWords';
import { useAccountList } from './useAccountList';
import { useTellChange } from './useTellChange';
import { usePlaceName } from './TaskRow';
import * as css from './Day.css';

/** One of the person's tasks, as it now is. */
export const useMyTask = (ref: TaskRef | undefined): MyTask | undefined => {
  const { groups, done } = useMyTasks();
  if (!ref) return undefined;
  return [...groups.flatMap(({ tasks }) => tasks), ...done].find(
    ({ room, eventId }) => room.roomId === ref.room_id && eventId === ref.event_id
  );
};

function Source({ room, eventId, onOpen }: { room: Room; eventId: string; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const place = usePlaceName();
  const message = useMessageRow(room, eventId);
  if (!message?.available) return null;
  return (
    <div className={css.PanelSource}>
      <h3 className={css.Part}>{t('Day.task.source', { place: place(room) })}</h3>
      <div className={css.Quote}>
        <Avatar size="200" radii="Pill" aria-hidden>
          <UserAvatar userId={message.senderId} src={message.avatarUrl} alt={message.sender} />
        </Avatar>
        <div style={{ minWidth: 0 }}>
          <strong>{message.sender}</strong>{' '}
          <span className={css.Muted}>
            {message.ts !== undefined &&
              changedWords(t, i18n.language, message.ts, Date.now(), (ts) =>
                formatTime(ts, i18n.language, hour24Clock)
              )}
          </span>
          <p className={css.QuoteText} dir="auto">
            {message.text}
          </p>
          <button type="button" className={css.Link} onClick={onOpen}>
            {t('Day.open_in_conversation')}
          </button>
        </div>
      </div>
    </div>
  );
}

type TaskFactsProps = { task: MyTask; onDone?: () => void; onLeave: () => void };

/** All there is to a task, and the changes it takes. */
export function TaskFacts({ task, onDone, onLeave }: TaskFactsProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const { push } = useDayLayers();
  const tell = useTellChange();
  const place = usePlaceName();
  const send = useSendTaskChange();
  const { keep } = useMyTasks();
  const { navigateRoom, navigateThread } = useRoomNavigate();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { room, eventId, threadId, state } = task;
  const ref = { room_id: room.roomId, event_id: eventId };
  const now = Date.now();
  const slot = useAccountList(TASK_SLOTS).find((each) => each.event_id === eventId);
  const owner = { userId: state.owner, name: ownerName(room, state.owner) };
  const time = (ts: number) => formatTime(ts, i18n.language, hour24Clock);
  const alone = room.roomId === useAtomValue(notesRoomIdAtom);
  const canChange = room.maySendMessage() && state.editors.has(mx.getSafeUserId());

  const open = () => {
    onLeave();
    if (threadId) navigateThread(room.roomId, threadId);
    else navigateRoom(room.roomId, eventId);
  };
  const openSource = () => {
    onLeave();
    if (threadId) navigateThread(room.roomId, threadId);
    else navigateRoom(room.roomId, state.source ?? eventId);
  };
  const finish = () => {
    const done = !state.done;
    if (done) keep(ref);
    onDone?.();
    tell(send(room, eventId, state.title, { done }), done ? t('Day.done') : t('Day.reopened'), () =>
      send(room, eventId, state.title, { done: !done })
    );
  };

  return (
    <>
      <h2 className={css.PanelTitle} dir="auto">
        {state.title}
      </h2>
      {canChange && (
        <>
          {!alone && (
            <ChoiceRow
              leading={<PersonFace room={room} person={owner} />}
              label={t('Tasks.owner')}
              value={state.owner === mx.getSafeUserId() ? t('Tasks.you') : owner.name}
              onClick={() => push({ kind: 'owner', task: ref })}
            />
          )}
          <ChoiceRow
            leading={<RowIcon src={Icons.Calendar} />}
            label={t('Tasks.due_date')}
            value={state.due ? dueWords(t, i18n.language, state.due, now) : t('Tasks.no_date')}
            onClick={() => push({ kind: 'due', task: ref })}
          />
        </>
      )}
      <ChoiceRow
        leading={<RowIcon src={Icons.RecentClock} />}
        label={t('Day.slot.title')}
        value={
          slot && slot.end_ts > now
            ? t('Day.slot.at', {
                day: dueWords(t, i18n.language, calendarDay(slot.start_ts), now),
                from: time(slot.start_ts),
                to: time(slot.end_ts),
              })
            : t('Day.slot.none')
        }
        onClick={() => push({ kind: 'slot', task: ref })}
      />
      {state.source && <Source room={room} eventId={state.source} onOpen={openSource} />}
      <div className={css.PanelActions}>
        <button
          type="button"
          className={classNames(css.Button, css.ButtonMain, css.ButtonTouch)}
          disabled={!room.maySendMessage()}
          onClick={finish}
        >
          <Icon size="200" src={Icons.Check} />
          {state.done ? t('Day.task.reopen') : t('Day.task.finish')}
        </button>
        <button
          type="button"
          className={classNames(css.Button, css.ButtonPlain, css.ButtonTouch)}
          onClick={open}
        >
          {alone ? t('Day.open_in_conversation') : t('Day.open_place', { place: place(room) })}
        </button>
      </div>
    </>
  );
}

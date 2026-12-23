import React, { FormEvent, useId, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { allRoomsAtom } from '../../state/room-list/roomList';
import { notesRoomIdAtom } from '../../state/notesRoom';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, formatDay } from '../tasks/taskDates';
import { useSendTaskChange } from '../tasks/useTask';
import { useDayToast } from './layerState';
import { dueWords } from './dayWords';
import { parseQuickAdd, QuickRoom } from './quickAddText';
import { useAddTask } from './useDayChanges';
import * as css from './Day.css';

/** The rooms where the person can post a task, by name. */
export const useTaskRooms = (): QuickRoom[] => {
  const mx = useMatrixClient();
  const ids = useAtomValue(allRoomsAtom);
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  return useMemo(
    () =>
      ids.flatMap((roomId) => {
        const room = mx.getRoom(roomId);
        if (!room || roomId === notesRoomId || room.isSpaceRoom() || !room.maySendMessage()) {
          return [];
        }
        return [{ roomId, name: room.name }];
      }),
    [mx, ids, notesRoomId]
  );
};

type QuickAddProps = {
  initial?: string;
  /** The day of a task whose text names none. */
  due?: CalendarDate;
  autoFocus?: boolean;
  tall?: boolean;
  onAdded?: () => void;
};

/**
 * A line that makes a task. It may say when and where: "call Ana tomorrow #design". Without a
 * room, only the person sees the task.
 */
export function QuickAdd({ initial = '', due, autoFocus, tall, onAdded }: QuickAddProps) {
  const { t, i18n } = useTranslation();
  const alive = useAlive();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const rooms = useTaskRooms();
  const add = useAddTask();
  const send = useSendTaskChange();
  const toast = useDayToast();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const now = Date.now();
  const read = useMemo(
    () =>
      parseQuickAdd(text, {
        today: calendarDay(now),
        language: i18n.language,
        words: { today: t('Tasks.today'), tomorrow: t('Tasks.tomorrow') },
        rooms,
      }),
    // The day only matters while someone types, which renders this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [text, rooms, t, i18n.language]
  );
  const when = read.due ?? due;

  const submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (busy || !read.title) return;
    setBusy(true);
    setFailed(false);
    try {
      const { room, eventId } = await add(
        { title: read.title, ...(when && { due: when }) },
        read.room?.roomId
      );
      // Taking it back closes it: a task may already have been answered in its room.
      toast(
        when ? t('Day.added_for', { day: dueWords(t, i18n.language, when, now) }) : t('Day.added'),
        () => {
          send(room, eventId, read.title, { done: true }).catch(() => toast(t('Tasks.failed')));
        }
      );
      if (!alive()) return;
      setText('');
      onAdded?.();
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setBusy(false);
      input.current?.focus();
    }
  };

  return (
    <form onSubmit={submit} data-quick-add>
      <div className={classNames(css.Quick, tall && css.QuickTall)}>
        <Icon size="200" src={Icons.Plus} />
        <input
          ref={input}
          id={id}
          className={css.QuickInput}
          value={text}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- a sheet's only field takes the keyboard.
          autoFocus={autoFocus}
          autoComplete="off"
          enterKeyHint="done"
          aria-label={t('Day.quick.label')}
          aria-describedby={`${id}-hint`}
          placeholder={t('Day.quick.label')}
          onChange={(evt) => setText(evt.currentTarget.value)}
        />
        <button
          type="submit"
          className={classNames(css.Button, css.ButtonSmall)}
          disabled={busy || !read.title}
        >
          {busy ? t('Tasks.saving') : t('Day.quick.add')}
        </button>
      </div>
      <p id={`${id}-hint`} className={css.Hint} aria-live="polite">
        {!text.trim() && t('Day.quick.hint')}
        {text.trim() && when && (
          <span key={when} className={css.HintPart}>
            {dueWords(t, i18n.language, when, now) ===
            formatDay(when, i18n.language, calendarDay(now))
              ? formatDay(when, i18n.language, calendarDay(now))
              : `${dueWords(t, i18n.language, when, now)}, ${formatDay(
                  when,
                  i18n.language,
                  calendarDay(now)
                )}`}
          </span>
        )}
        {text.trim() && (
          <span key={read.room?.roomId ?? 'me'} className={css.HintPart}>
            {read.room ? `#${read.room.name}` : t('Notes.only_you')}
          </span>
        )}
      </p>
      {failed && (
        <p role="alert" className={css.Failed}>
          {t('Tasks.failed')}
        </p>
      )}
    </form>
  );
}

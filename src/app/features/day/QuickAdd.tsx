import React, {
  FormEvent,
  KeyboardEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { allRoomsAtom } from '../../state/room-list/roomList';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { factoryRoomIdByActivity } from '../../utils/sort';
import type { CalendarDate } from '../tasks/taskContent';
import { calendarDay, formatDay } from '../tasks/taskDates';
import { dueWords } from './dayWords';
import {
  cutRoomToken,
  isWholeName,
  matchRooms,
  parseQuickAdd,
  QuickRoom,
  RoomToken,
  roomTokenAt,
} from './quickAddText';
import { RoomOptions } from './RoomOptions';
import { useNewTask } from './useNewTask';
import * as css from './Day.css';

/** Enough to scroll through; anything else is found by its name. */
const MAX_OPTIONS = 20;
const NO_ROOMS: QuickRoom[] = [];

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

/** The list of rooms for the `#` that is being typed. */
const useRoomToken = (rooms: QuickRoom[]) => {
  const mx = useMatrixClient();
  const [token, setToken] = useState<RoomToken>();
  const [active, setActive] = useState(0);
  // Where a list was closed with Escape: it stays closed for that `#`.
  const closedAt = useRef<number>();
  const open = !!token;
  // Sorted as it opens: rows must not move under the finger when a message arrives.
  const recent = useMemo(() => {
    if (!open) return NO_ROOMS;
    const byActivity = factoryRoomIdByActivity(mx);
    return [...rooms].sort((a, b) => byActivity(a.roomId, b.roomId));
  }, [mx, rooms, open]);
  const options = useMemo(
    () => (token ? matchRooms(recent, token.query).slice(0, MAX_OPTIONS) : NO_ROOMS),
    [recent, token]
  );
  const read = (text: string, caret: number | null) => {
    const next = roomTokenAt(text, caret ?? text.length);
    if (next?.at !== closedAt.current) closedAt.current = undefined;
    setToken(next && next.at === closedAt.current ? undefined : next);
    if (next?.query !== token?.query) setActive(0);
  };
  const close = () => setToken(undefined);
  const dismiss = () => {
    closedAt.current = token?.at;
    close();
  };
  return { token, options, active, setActive, read, close, dismiss };
};

type QuickAddProps = {
  initial?: string;
  /** The day of a task whose text names none. */
  due?: CalendarDate;
  autoFocus?: boolean;
  /** In a sheet or dialog, where the list of rooms takes its place over the field. */
  tall?: boolean;
  onAdded?: () => void;
};

/**
 * A line that makes a task. It may say when, and where after a `#`, which lists the rooms.
 * Without a room, only the person sees the task.
 */
export function QuickAdd({ initial = '', due, autoFocus, tall, onAdded }: QuickAddProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const rooms = useTaskRooms();
  const { addTask } = useNewTask();
  const [text, setText] = useState(initial);
  const [chosen, setChosen] = useState<QuickRoom>();
  const [caret, setCaret] = useState<{ at: number }>();
  const { token, options, active, setActive, read, close, dismiss } = useRoomToken(rooms);
  const choosing = options.length > 0;
  const now = Date.now();
  const task = useMemo(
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
  const when = task.due ?? due;
  const room = task.room ?? chosen;

  useLayoutEffect(() => {
    if (caret) input.current?.setSelectionRange(caret.at, caret.at);
  }, [caret]);
  useLayoutEffect(() => {
    if (tall && choosing) input.current?.scrollIntoView({ block: 'nearest' });
  }, [tall, choosing]);

  const pick = (picked: QuickRoom) => {
    if (!token) return;
    const rest = cutRoomToken(text, token, input.current?.selectionStart ?? text.length);
    setText(rest.text);
    setCaret({ at: rest.caret });
    setChosen(picked);
    close();
    input.current?.focus();
  };
  const submit = (evt: FormEvent | KeyboardEvent) => {
    evt.preventDefault();
    if (token && choosing && !(active === 0 && isWholeName(options, token.query))) {
      pick(options[active]);
      return;
    }
    if (!task.title) return;
    addTask({ title: task.title, ...(when && { due: when }) }, room?.roomId, tall);
    setText('');
    setChosen(undefined);
    close();
    if (onAdded) onAdded();
    else input.current?.focus();
  };
  const handleKeyDown = (evt: KeyboardEvent) => {
    if (!choosing || evt.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[evt.key];
    if (step) {
      evt.preventDefault();
      setActive((active + step + options.length) % options.length);
    } else if (evt.key === 'Enter') {
      submit(evt);
    } else if (evt.key === 'Tab' && !evt.shiftKey) {
      evt.preventDefault();
      pick(options[active]);
    } else if (evt.key === 'Escape') {
      // Only the list closes, not the sheet around it.
      evt.preventDefault();
      evt.stopPropagation();
      dismiss();
    }
  };

  const listId = `${id}-rooms`;
  const list = choosing && (
    <RoomOptions
      id={listId}
      rooms={options}
      active={active}
      onPick={pick}
      under={tall ? undefined : field}
    />
  );
  const day = when && formatDay(when, i18n.language, calendarDay(now));
  const dayWords = when && dueWords(t, i18n.language, when, now);
  const none = !!token?.query && !choosing && !/\s/.test(token.query);

  return (
    <form onSubmit={submit} data-quick-add>
      {tall && list}
      <div ref={field} className={classNames(css.Quick, tall && css.QuickTall)}>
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
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={choosing}
          aria-controls={choosing ? listId : undefined}
          aria-activedescendant={choosing ? `${listId}-${active}` : undefined}
          aria-label={t('Day.quick.label')}
          aria-describedby={`${id}-hint`}
          placeholder={t('Day.quick.label')}
          onChange={(evt) => {
            const { value, selectionStart } = evt.currentTarget;
            setText(value);
            read(value, selectionStart);
          }}
          onSelect={(evt) => {
            if (token) read(evt.currentTarget.value, evt.currentTarget.selectionStart);
          }}
          onKeyDown={handleKeyDown}
          onBlur={close}
        />
        <button
          type="submit"
          className={classNames(
            css.Button,
            css.ButtonSmall,
            css.QuickButton,
            tall && css.ButtonTouch
          )}
          disabled={!task.title && !choosing}
          // Keeps the focus in the field, and the keyboard up for the next task.
          onMouseDown={(evt) => evt.preventDefault()}
        >
          {t('Day.quick.add')}
        </button>
      </div>
      {!tall && list}
      <div id={`${id}-hint`} className={css.Hint} aria-live="polite">
        {!text.trim() && !chosen && t('Day.quick.hint')}
        {(text.trim() || chosen) && (
          <>
            {when && (
              <span key={when} className={css.HintPart}>
                {dayWords === day ? day : `${dayWords}, ${day}`}
              </span>
            )}
            {chosen && room === chosen ? (
              <button
                type="button"
                className={classNames(css.HintPart, css.RoomChip)}
                aria-label={t('WorkNotices.sources.remove_name', { name: `#${chosen.name}` })}
                onMouseDown={(evt) => evt.preventDefault()}
                onClick={() => setChosen(undefined)}
              >
                <span className={css.Cut} dir="auto">
                  #{chosen.name}
                </span>
                <Icon size="100" src={Icons.Cross} />
              </button>
            ) : (
              <span key={room?.roomId ?? 'me'} className={css.HintPart}>
                {room ? `#${room.name}` : t('Notes.only_you')}
              </span>
            )}
            {none && <span>{t('Room.search.no_room')}</span>}
          </>
        )}
      </div>
    </form>
  );
}

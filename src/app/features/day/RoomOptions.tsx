import React, {
  CSSProperties,
  RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { RoomRowAvatar } from '../../pages/client/phone/chrome/RoomRowAvatar';
import { mDirectAtom } from '../../state/mDirectList';
import { roomToParentsAtom } from '../../state/room/roomToParents';
import type { QuickRoom } from './quickAddText';
import * as css from './Day.css';

const GAP = 4;
const MAX_HEIGHT = 264;
/** With less than this under the field, the page scrolls to make room. */
const MIN_HEIGHT = 150;

/** Where the screen ends for the eye: at the keyboard, whether or not it shrinks the page. */
const visibleBottom = (): number => {
  const covered = getComputedStyle(document.documentElement).getPropertyValue('--rimpo-inset-ime');
  const { visualViewport: shown } = window;
  const bottom = shown ? shown.offsetTop + shown.height : window.innerHeight;
  return Math.min(bottom, window.innerHeight - (parseFloat(covered) || 0));
};

/** Under the field and over everything else, so that no container or bar cuts it. */
const usePlaceUnder = (field: RefObject<HTMLElement> | undefined, count: number) => {
  const [place, setPlace] = useState<CSSProperties>();
  useLayoutEffect(() => {
    const element = field?.current;
    if (!element) return undefined;
    const measure = () => {
      const { left, bottom, width } = element.getBoundingClientRect();
      const top = bottom + GAP;
      setPlace({ left, top, width, maxHeight: Math.min(MAX_HEIGHT, visibleBottom() - top - GAP) });
    };
    if (visibleBottom() - element.getBoundingClientRect().bottom < MIN_HEIGHT) {
      element.scrollIntoView({ block: 'start' });
    }
    measure();
    window.visualViewport?.addEventListener('resize', measure);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.visualViewport?.removeEventListener('resize', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [field, count]);
  return place;
};

type RoomOptionsProps = {
  id: string;
  rooms: QuickRoom[];
  active: number;
  onPick: (room: QuickRoom) => void;
  /** The field it opens under. Without one it takes its place among what is around it. */
  under?: RefObject<HTMLElement>;
};

/** The rooms for a `#` being typed. The field keeps the focus, and with it the keyboard. */
export function RoomOptions({ id, rooms, active, onPick, under }: RoomOptionsProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const directs = useAtomValue(mDirectAtom);
  const parents = useAtomValue(roomToParentsAtom);
  const list = useRef<HTMLDivElement>(null);
  const place = usePlaceUnder(under, rooms.length);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, rooms]);

  const noteOf = (roomId: string): string =>
    directs.has(roomId)
      ? t('Pages.activity.context_direct', { count: 1 })
      : [...(parents.get(roomId) ?? [])]
          .flatMap((space) => mx.getRoom(space)?.name ?? [])
          .join(', ');

  const options = (
    <div
      ref={list}
      id={id}
      role="listbox"
      aria-label={t('Room.search.rooms')}
      className={classNames(css.RoomList, under && css.RoomListOver)}
      style={place}
    >
      {rooms.map((room, index) => {
        const note = noteOf(room.roomId);
        return (
          // The keyboard moves through the options from the field, which has the focus.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <div
            key={room.roomId}
            id={`${id}-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={index === active}
            className={css.RoomOption}
            onMouseDown={(evt) => evt.preventDefault()}
            onClick={() => onPick(room)}
          >
            <RoomRowAvatar roomId={room.roomId} size={32} />
            <span className={css.ChoiceText}>
              <span className={classNames(css.ChoiceName, css.Cut)} dir="auto">
                {room.name}
              </span>
              {note && (
                <span className={classNames(css.ChoiceNote, css.Cut)} dir="auto">
                  {note}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
  return under ? createPortal(options, document.body) : options;
}

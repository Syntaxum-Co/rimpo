import { useCallback, useEffect, useRef, useState } from 'react';
import { Direction, Filter, MatrixEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { mergeFiles } from './roomFiles';

const PAGE_SIZE = 50;
const WANTED = 12;
/** An encrypted room can't be asked for files only, so a request may bring none. */
const MAX_REQUESTS = 5;

/**
 * The room's files, newest first, read from the server a page at a time. The pages are the
 * list's own: the timeline on screen does not move while someone looks further back.
 */
export const useRoomFiles = (room: Room) => {
  const mx = useMatrixClient();
  const [files, setFiles] = useState<MatrixEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const from = useRef<string | null>(null);
  const run = useRef(0);

  const loadMore = useCallback(async () => {
    run.current += 1;
    const { current } = run;
    setLoading(true);
    setFailed(false);
    const filter = new Filter(mx.getUserId());
    filter.setDefinition({
      room: {
        timeline: room.hasEncryptionStateEvent()
          ? { types: ['m.room.message', 'm.room.encrypted'] }
          : { types: ['m.room.message'], contains_url: true },
      },
    });
    const toEvent = mx.getEventMapper({ decrypt: false });
    try {
      let found = 0;
      for (let i = 0; i < MAX_REQUESTS && found < WANTED; i += 1) {
        // Each page starts where the one before ended.
        // eslint-disable-next-line no-await-in-loop
        const page = await mx.createMessagesRequest(
          room.roomId,
          from.current,
          PAGE_SIZE,
          Direction.Backward,
          filter
        );
        const events = page.chunk.map(toEvent);
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(events.map((mEvent) => mx.decryptEventIfNeeded(mEvent)));
        if (run.current !== current) return;
        const added = mergeFiles([], events);
        found += added.length;
        setFiles((list) => mergeFiles(list, added));
        if (!page.end || page.chunk.length === 0) {
          setHasMore(false);
          break;
        }
        from.current = page.end;
      }
    } catch {
      if (run.current === current) setFailed(true);
    }
    if (run.current === current) setLoading(false);
  }, [mx, room]);

  useEffect(() => {
    from.current = null;
    setFiles([]);
    setHasMore(true);
    loadMore();
    const handleTimeline = (mEvent: MatrixEvent, eventRoom: Room | undefined) => {
      if (eventRoom?.roomId !== room.roomId || mEvent.getId()?.startsWith('~')) return;
      setFiles((list) => mergeFiles(list, [mEvent]));
    };
    const handleRedaction = () => setFiles((list) => list.filter((mEvent) => !mEvent.isRedacted()));
    room.on(RoomEvent.Timeline, handleTimeline);
    room.on(RoomEvent.Redaction, handleRedaction);
    return () => {
      // Answers still on their way belong to the list that was closed.
      run.current += 1;
      room.removeListener(RoomEvent.Timeline, handleTimeline);
      room.removeListener(RoomEvent.Redaction, handleRedaction);
    };
  }, [room, loadMore]);

  return { files, loading, failed, hasMore, loadMore };
};

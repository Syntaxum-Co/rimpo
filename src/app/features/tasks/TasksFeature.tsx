import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MatrixEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { TaskSheet } from '../../pages/client/phone/tasks/TaskSheet';
import { TaskDialog } from './TaskDialog';
import { startTaskTracker } from './TaskTracker';
import { useFollowNewTasks } from './newTasks';
import { forgetTasks } from './useTask';

/** Finds the person's tasks while the app runs, and holds the sheet that makes and changes one. */
export function TasksFeature() {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;

  useEffect(() => startTaskTracker(mx), [mx]);
  useFollowNewTasks();

  useEffect(() => {
    const onReset = (room: Room | undefined) => {
      if (room) forgetTasks(client, room.roomId);
    };
    const onRedaction = (_: MatrixEvent, room: Room) => forgetTasks(client, room.roomId);
    mx.on(RoomEvent.TimelineReset, onReset);
    mx.on(RoomEvent.Redaction, onRedaction);
    return () => {
      mx.off(RoomEvent.TimelineReset, onReset);
      mx.off(RoomEvent.Redaction, onRedaction);
    };
  }, [mx, client]);

  return mobile ? <TaskSheet /> : <TaskDialog />;
}

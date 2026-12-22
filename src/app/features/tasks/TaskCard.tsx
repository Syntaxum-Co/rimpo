import React, { useEffect, useReducer } from 'react';
import { Avatar } from 'folds';
import classNames from 'classnames';
import { useSetAtom } from 'jotai';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { UserAvatar } from '../../components/user-avatar';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { mxcUrlToHttp } from '../../utils/matrix';
import { getMemberAvatarMxc } from '../../utils/room';
import { DueLabel } from './DueLabel';
import { TaskCheck } from './TaskCheck';
import { taskEditorAtom } from './taskEditorAtom';
import { getTaskTracker } from './TaskTracker';
import { ownerName } from './taskWords';
import { useTask, useToggleTask } from './useTask';
import * as css from './TaskCard.css';

/** Members load on demand, so someone unknown may only be someone not loaded yet. */
const useIsAbsent = (room: Room, userId: string | undefined): boolean => {
  const alive = useAlive();
  const [, update] = useReducer((count: number) => count + 1, 0);
  const member = userId ? room.getMember(userId) : null;
  const unknown = !!userId && !member;
  useEffect(() => {
    if (unknown) {
      room
        .loadMembersIfNeeded()
        .then(() => alive() && update())
        .catch(() => undefined);
    }
  }, [room, unknown, alive]);
  return member ? member.membership !== 'join' : unknown && room.membersLoaded();
};

/** A task in the conversation: what, who and when, and whether it is done. */
export function TaskCard({ room, mEvent }: { room: Room; mEvent: MatrixEvent }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const edit = useSetAtom(taskEditorAtom);
  const taskId = mEvent.getId() ?? '';
  const { state, ready } = useTask(room, mEvent);
  const { done, toggle, failed } = useToggleTask(room, taskId, state);
  const absent = useIsAbsent(room, state?.owner);
  const me = mx.getSafeUserId();

  // The list may lack a task that this device couldn't find by itself.
  const mine = ready && !!state && state.owner === me && !state.done;
  useEffect(() => {
    if (mine) getTaskTracker(mx)?.seen(room, taskId);
  }, [mine, mx, room, taskId]);

  if (!state) return null;
  const { title, owner, due } = state;
  const canChange = ready && state.editors.has(me) && room.maySendMessage();
  const name = ownerName(room, owner);
  const mxc = getMemberAvatarMxc(room, owner);

  const body = (
    <>
      <span className={classNames(css.Title, done && css.TitleDone)} dir="auto">
        {title}
      </span>
      <span className={css.Facts}>
        <span className={css.Fact}>
          <Avatar size="200" radii="Pill" aria-hidden>
            <UserAvatar
              userId={owner}
              src={
                mxc ? mxcUrlToHttp(mx, mxc, authenticated, 48, 48, 'crop') ?? undefined : undefined
              }
              alt=""
            />
          </Avatar>
          <bdi>{absent ? t('Tasks.owner_left', { name }) : name}</bdi>
        </span>
        {due && <DueLabel due={due} done={done} />}
      </span>
    </>
  );
  return (
    <div
      className={css.Card}
      role="group"
      aria-label={t('Tasks.task_name', { title })}
      data-task={done ? 'done' : 'open'}
    >
      <TaskCheck
        title={title}
        done={done}
        onToggle={ready && !canChange ? undefined : toggle}
        disabled={!ready}
      />
      <div style={{ flexGrow: 1, minWidth: 0 }}>
        {canChange ? (
          <button
            type="button"
            className={css.Body}
            style={{ width: '100%' }}
            title={t('Tasks.change')}
            onClick={() => edit({ room, taskId, state })}
          >
            {body}
          </button>
        ) : (
          <div className={css.Body}>{body}</div>
        )}
        {failed && (
          <p role="alert" className={css.Failed}>
            {t('Tasks.failed')}
          </p>
        )}
      </div>
    </div>
  );
}

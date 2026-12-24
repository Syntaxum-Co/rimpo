import { describe, expect, it } from 'vitest';
import { EventStatus, MatrixEvent, Room } from 'matrix-js-sdk';
import { buildTaskChange, buildTask, TaskChange } from './taskContent';
import { taskStateOf } from './taskEvents';

const ME = '@me:x';
const WORDS = { lines: ['Plan'] };
const event = (id: string, ts: number, content: object) =>
  new MatrixEvent({
    type: 'm.room.message',
    room_id: '!r:x',
    event_id: id,
    sender: ME,
    origin_server_ts: ts,
    content,
  });
const change = (id: string, ts: number, what: TaskChange, status: EventStatus | null = null) => {
  const made = event(id, ts, buildTaskChange('$task', what, WORDS, ME));
  made.status = status;
  return made;
};
const state = (inRoom: MatrixEvent[]) => {
  const room = {
    relations: { getChildEventsForEvent: () => ({ getRelations: () => inRoom }) },
  } as unknown as Room;
  return taskStateOf(room, event('$task', 1, buildTask({ title: 'Plan', owner: ME }, WORDS, ME)));
};

describe('taskStateOf', () => {
  it('keeps the order of changes that sync has not brought back', () => {
    const done = (id: string) => change(id, 10, { done: true }, EventStatus.SENT);
    const open = (id: string) => change(id, 11, { done: false }, EventStatus.SENT);
    expect(state([done('$a'), open('$b')])?.done).toBe(false);
    expect(state([done('$b'), open('$a')])?.done).toBe(false);
  });

  it('puts a change on its way last, also when this clock is behind', () => {
    const changes = [
      change('$a', 5000, { done: true }),
      change('~b', 10, { done: false }, EventStatus.SENDING),
    ];
    expect(state(changes)?.done).toBe(false);
  });
});

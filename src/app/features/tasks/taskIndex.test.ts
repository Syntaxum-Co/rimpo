import { describe, expect, it } from 'vitest';
import { MAX_MY_TASKS, parseMyTasks, updateMyTasks } from './taskIndex';

const ref = (event: string, room = '!a:example.org') => ({ room_id: room, event_id: `$${event}` });
const list = (...items: unknown[]) => ({ version: 1, items });
const everywhere = () => true;

describe('parseMyTasks', () => {
  it('keeps well-formed references once each, without anything else in them', () => {
    const items = [{ ...ref('1'), title: 'secret' }, ref('1'), null, { room_id: 'a' }, ref('2')];
    expect(parseMyTasks(list(...items))).toEqual([ref('1'), ref('2')]);
  });

  it('reads nothing from another version or shape', () => {
    expect(parseMyTasks({ version: 2, items: [ref('1')] })).toEqual([]);
    expect(parseMyTasks({ version: 1, items: 'x' })).toEqual([]);
    expect(parseMyTasks(undefined)).toEqual([]);
  });
});

describe('updateMyTasks', () => {
  const add = (event: string, room?: string) => ({ ref: ref(event, room), listed: true });
  const drop = (event: string) => ({ ref: ref(event), listed: false });

  it('adds in front and removes', () => {
    expect(updateMyTasks(list(ref('1'), ref('2')), [add('3'), drop('1')], everywhere)).toEqual(
      list(ref('3'), ref('2'))
    );
  });

  it('writes nothing when nothing changes', () => {
    expect(updateMyTasks(list(ref('1')), [add('1'), drop('2')], everywhere)).toBeUndefined();
    expect(updateMyTasks(undefined, [drop('2')], everywhere)).toBeUndefined();
  });

  it('never writes over the list of a newer app', () => {
    expect(updateMyTasks({ version: 2, items: [] }, [add('1')], everywhere)).toBeUndefined();
  });

  it('stays bounded, and lets go of rooms the person left first', () => {
    const full = Array.from({ length: MAX_MY_TASKS }, (_, index) =>
      ref(`${index}`, index === 5 ? '!left:example.org' : undefined)
    );
    const joined = (room: string) => room !== '!left:example.org';
    const next = updateMyTasks(list(...full), [add('new'), add('newer')], joined);
    expect(next?.items).toHaveLength(MAX_MY_TASKS);
    expect(next?.items[0]).toEqual(ref('new'));
    expect(next?.items).toContainEqual(ref('0'));
    expect(next?.items).not.toContainEqual(ref('newer'));
    expect(next?.items).not.toContainEqual(ref('5', '!left:example.org'));
  });
});

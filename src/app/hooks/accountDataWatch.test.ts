import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { ClientEvent, MatrixClient, MatrixEvent } from 'matrix-js-sdk';
import { watchAccountData } from './accountDataWatch';

const TYPE = 'com.rimpo.reminders';

const account = () => {
  const stored = new Map<string, MatrixEvent>();
  const emitter = Object.assign(new EventEmitter(), {
    getAccountData: (type: string) => stored.get(type),
  });
  return {
    mx: emitter as unknown as MatrixClient,
    sync: (type: string, content: object) => {
      const event = new MatrixEvent({ type, content });
      stored.set(type, event);
      emitter.emit(ClientEvent.AccountData, event);
      return event;
    },
  };
};

describe('watchAccountData', () => {
  it('brings what changed between drawing a view and watching', () => {
    const { mx, sync } = account();
    sync(TYPE, { items: [] });
    const drawn = mx.getAccountData(TYPE as any);
    const arrived = sync(TYPE, { items: [1] });
    const onEvent = vi.fn();
    watchAccountData(mx, TYPE, onEvent);
    expect(arrived).not.toBe(drawn);
    expect(onEvent).toHaveBeenLastCalledWith(arrived);
  });

  it('follows its own type until it is stopped', () => {
    const { mx, sync } = account();
    const onEvent = vi.fn();
    const stop = watchAccountData(mx, TYPE, onEvent);
    expect(onEvent).toHaveBeenLastCalledWith(undefined);
    sync('m.direct', {});
    expect(onEvent).toHaveBeenCalledTimes(1);
    const event = sync(TYPE, {});
    expect(onEvent).toHaveBeenLastCalledWith(event);
    stop();
    sync(TYPE, {});
    expect(onEvent).toHaveBeenCalledTimes(2);
  });
});

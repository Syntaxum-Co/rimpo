import { describe, expect, it, vi } from 'vitest';
import { createBackStack } from './backStack';

describe('createBackStack', () => {
  it('closes only the top layer when back lands on the earlier layer', () => {
    const stack = createBackStack();
    const closeScreen = vi.fn();
    const closeSheet = vi.fn();
    stack.push('screen', closeScreen);
    stack.push('sheet', closeSheet);

    stack.handlePop('screen');

    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(closeScreen).not.toHaveBeenCalled();
  });

  it('closes the remaining layer when back lands on an entry without a layer', () => {
    const stack = createBackStack();
    const closeScreen = vi.fn();
    const closeSheet = vi.fn();
    stack.push('screen', closeScreen);
    stack.push('sheet', closeSheet);

    stack.handlePop('screen');
    stack.handlePop(undefined);

    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(closeScreen).toHaveBeenCalledTimes(1);
  });

  it('closes every layer above the new state, topmost first', () => {
    const stack = createBackStack();
    const order: string[] = [];
    stack.push('a', () => order.push('a'));
    stack.push('b', () => order.push('b'));

    stack.handlePop(undefined);

    expect(order).toEqual(['b', 'a']);
  });

  it('treats popping an already-closed id as a no-op', () => {
    const stack = createBackStack();
    const close = vi.fn();
    stack.push('sheet', close);
    stack.handlePop(undefined);

    expect(stack.pop('sheet')).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not close a layer that was popped programmatically', () => {
    const stack = createBackStack();
    const close = vi.fn();
    stack.push('sheet', close);

    expect(stack.pop('sheet')).toBe(true);
    stack.handlePop(undefined);

    expect(close).not.toHaveBeenCalled();
  });

  it('closes nothing when back lands below a layer that closed by itself', () => {
    const stack = createBackStack();
    const closeScreen = vi.fn();
    stack.push('screen', closeScreen);
    stack.push('sheet', vi.fn());

    // The sheet closes itself and the caller goes back over its entry: that popstate lands
    // on the screen layer and must not close it.
    stack.pop('sheet');
    stack.handlePop('screen');
    expect(closeScreen).not.toHaveBeenCalled();

    // A later back press closes the screen as usual.
    stack.handlePop(undefined);
    expect(closeScreen).toHaveBeenCalledTimes(1);
  });

  it('closes every layer when back lands on a stale layer entry', () => {
    const stack = createBackStack();
    const close = vi.fn();
    stack.push('sheet', close);

    stack.handlePop('closed-earlier');

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('ignores a second push of the same id', () => {
    const stack = createBackStack();
    const first = vi.fn();
    const second = vi.fn();
    stack.push('sheet', first);
    stack.push('sheet', second);

    stack.handlePop(undefined);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });
});

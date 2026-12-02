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

  it('goes back over two layers that closed by themselves together', () => {
    const stack = createBackStack();
    const closeScreen = vi.fn();
    const closeSheet = vi.fn();
    stack.push('screen', closeScreen);
    stack.push('sheet', closeSheet);

    stack.pop('sheet');
    stack.pop('screen');

    // History still sits on the sheet's entry: both entries go in one step.
    expect(stack.flush('sheet')).toBe(2);
    // That popstate lands below both layers and closes nothing more.
    expect(stack.handlePop(undefined)).toBe(0);
    expect(closeScreen).not.toHaveBeenCalled();
    expect(closeSheet).not.toHaveBeenCalled();
  });

  it('skips the entry of a lower layer that closed while a higher one stayed open', () => {
    const stack = createBackStack();
    const closeSheet = vi.fn();
    stack.push('screen', vi.fn());
    stack.push('sheet', closeSheet);

    stack.pop('screen');
    // The sheet still owns the top entry: nothing to go back over yet.
    expect(stack.flush('sheet')).toBe(0);

    // Back closes the sheet and lands on the screen's dead entry: go back once more.
    expect(stack.handlePop('screen')).toBe(1);
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(stack.handlePop(undefined)).toBe(0);
  });

  it('keeps a closed layer entry when something navigated on top of it', () => {
    const stack = createBackStack();
    stack.push('sheet', vi.fn());
    stack.pop('sheet');

    // A route was pushed over the sheet's entry before the flush.
    expect(stack.flush(undefined)).toBe(0);
    // Back from that route lands on the dead entry and skips it.
    expect(stack.handlePop('sheet')).toBe(1);
    expect(stack.handlePop(undefined)).toBe(0);
  });

  it('goes back once for a single layer that closed by itself', () => {
    const stack = createBackStack();
    stack.push('screen', vi.fn());
    stack.push('sheet', vi.fn());

    stack.pop('sheet');

    expect(stack.flush('sheet')).toBe(1);
    expect(stack.flush('screen')).toBe(0);
  });
});

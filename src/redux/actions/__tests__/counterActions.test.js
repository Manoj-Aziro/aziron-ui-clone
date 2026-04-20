import { describe, expect, it, vi } from 'vitest';

import { fetchCounterValue } from '../counterActions';

describe('counterActions', () => {
  it('creates thunk metadata with expected type', () => {
    expect(fetchCounterValue.typePrefix).toBe('counter/fetchCounterValue');
  });

  it('resolves with a number between 0 and 9', async () => {
    vi.useFakeTimers();
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.42);

    const dispatch = vi.fn();
    const getState = vi.fn();

    const promise = fetchCounterValue()(dispatch, getState, undefined);
    vi.advanceTimersByTime(450);

    const action = await promise;

    expect(action.type).toBe('counter/fetchCounterValue/fulfilled');
    expect(action.payload).toBe(4);
    expect(randomSpy).toHaveBeenCalled();

    vi.useRealTimers();
    randomSpy.mockRestore();
  });
});

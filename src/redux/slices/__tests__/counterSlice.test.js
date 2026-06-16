import { describe, expect, it } from 'vitest';

import reducer, { decrement, increment, reset } from '../counterSlice';
import { fetchCounterValue } from '../../actions/counterActions';

describe('counterSlice', () => {
  it('returns initial state', () => {
    expect(reducer(undefined, { type: 'unknown' })).toEqual({
      value: 0,
      status: 'idle',
      error: null,
    });
  });

  it('handles increment, decrement and reset', () => {
    let state = reducer(undefined, increment());
    expect(state.value).toBe(1);

    state = reducer(state, decrement());
    expect(state.value).toBe(0);

    state = reducer({ ...state, value: 7 }, reset());
    expect(state.value).toBe(0);
  });

  it('handles async pending/fulfilled/rejected states', () => {
    let state = reducer(undefined, fetchCounterValue.pending('', undefined));
    expect(state.status).toBe('loading');
    expect(state.error).toBeNull();

    state = reducer(state, fetchCounterValue.fulfilled(9, '', undefined));
    expect(state.status).toBe('succeeded');
    expect(state.value).toBe(9);

    state = reducer(state, fetchCounterValue.rejected(null, '', undefined, 'boom'));
    expect(state.status).toBe('failed');
    expect(state.error).toBe('boom');
  });

  it('rejected without a payload falls back to "Unknown error"', () => {
    const state = reducer(
      { value: 1, status: 'loading', error: null },
      fetchCounterValue.rejected(new Error('x'), '', undefined, undefined)
    );
    expect(state.status).toBe('failed');
    expect(state.error).toBe('Unknown error');
  });
});

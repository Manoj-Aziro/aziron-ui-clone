import { describe, expect, it } from 'vitest';

import reducer, { clearToolsCat, delToolsCat, setToolsCat } from '../createAgentSlice';

describe('createAgentSlice', () => {
  it('returns initial state', () => {
    expect(reducer(undefined, { type: 'unknown' })).toEqual({ toolsCat: {} });
  });

  it('merges tool categories via setToolsCat', () => {
    const state = reducer({ toolsCat: { a: ['x'] } }, setToolsCat({ b: ['y'], a: ['x', 'z'] }));

    expect(state.toolsCat).toEqual({ a: ['x', 'z'], b: ['y'] });
  });

  it('removes and clears tool categories', () => {
    let state = reducer({ toolsCat: { a: ['x'], b: ['y'] } }, delToolsCat('a'));
    expect(state.toolsCat).toEqual({ b: ['y'] });

    state = reducer(state, clearToolsCat());
    expect(state.toolsCat).toEqual({});
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('store module', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('configures store with auth preloaded state when available', async () => {
    const fakeStore = {
      getState: vi.fn(() => ({ auth: { token: 't1' } })),
      subscribe: vi.fn(),
    };

    const configureStore = vi.fn(() => fakeStore);
    const loadAuthState = vi.fn(() => ({ token: 'persisted-token' }));

    vi.doMock('@reduxjs/toolkit', () => ({ configureStore }));
    vi.doMock('@/lib/authStorage', () => ({
      clearAuthState: vi.fn(),
      loadAuthState,
      persistAuthState: vi.fn(),
      selectPersistableAuth: vi.fn((auth) => ({ token: auth?.token ?? null })),
    }));
    vi.doMock('../reducer', () => ({ default: vi.fn((state = {}, _action) => state) }));
    vi.doMock('@/constants', () => ({ DEV_ENV: true }));

    await import('../store');

    expect(configureStore).toHaveBeenCalledTimes(1);
    const call = configureStore.mock.calls[0][0];

    expect(call.devTools).toBe(true);
    expect(call.preloadedState).toEqual({ auth: { token: 'persisted-token' } });
    expect(loadAuthState).toHaveBeenCalled();
  });

  it('persists auth on changes and clears when token removed', async () => {
    const subscribers = [];
    const stateRef = { current: { auth: { token: 'first' } } };
    const fakeStore = {
      getState: vi.fn(() => stateRef.current),
      subscribe: vi.fn((cb) => {
        subscribers.push(cb);
        return vi.fn();
      }),
    };

    const configureStore = vi.fn(() => fakeStore);
    const persistAuthState = vi.fn();
    const clearAuthState = vi.fn();
    const selectPersistableAuth = vi.fn((auth) => ({ token: auth?.token ?? null }));

    vi.doMock('@reduxjs/toolkit', () => ({ configureStore }));
    vi.doMock('@/lib/authStorage', () => ({
      clearAuthState,
      loadAuthState: vi.fn(() => null),
      persistAuthState,
      selectPersistableAuth,
    }));
    vi.doMock('../reducer', () => ({ default: vi.fn((state = {}, _action) => state) }));
    vi.doMock('@/constants', () => ({ DEV_ENV: false }));

    await import('../store');

    expect(fakeStore.subscribe).toHaveBeenCalledTimes(1);

    stateRef.current = { auth: { token: 'second' } };
    subscribers[0]();
    expect(persistAuthState).toHaveBeenCalledWith({ token: 'second' });

    stateRef.current = { auth: { token: null } };
    subscribers[0]();
    expect(clearAuthState).toHaveBeenCalled();

    expect(selectPersistableAuth).toHaveBeenCalled();
  });

  it('preloads undefined when no persisted auth state exists', async () => {
    const fakeStore = {
      getState: vi.fn(() => ({ auth: null })),
      subscribe: vi.fn(),
    };
    const configureStore = vi.fn(() => fakeStore);
    const loadAuthState = vi.fn(() => null);

    vi.doMock('@reduxjs/toolkit', () => ({ configureStore }));
    vi.doMock('@/lib/authStorage', () => ({
      clearAuthState: vi.fn(),
      loadAuthState,
      persistAuthState: vi.fn(),
      selectPersistableAuth: vi.fn(() => ({ token: null })),
    }));
    vi.doMock('../reducer', () => ({ default: vi.fn((state = {}) => state) }));
    vi.doMock('@/constants', () => ({ DEV_ENV: false }));

    await import('../store');

    expect(loadAuthState).toHaveBeenCalled();
    expect(configureStore.mock.calls[0][0].preloadedState).toBeUndefined();
  });

  it('subscriber ignores unchanged auth reference and no-op when serialized auth is identical', async () => {
    const subscribers = [];
    const sharedAuth = { token: 'same' };
    const stateRef = { current: { auth: sharedAuth } };
    const fakeStore = {
      getState: vi.fn(() => stateRef.current),
      subscribe: vi.fn((cb) => {
        subscribers.push(cb);
        return vi.fn();
      }),
    };

    const configureStore = vi.fn(() => fakeStore);
    const persistAuthState = vi.fn();
    const selectPersistableAuth = vi.fn((auth) => ({ token: auth?.token ?? null }));

    vi.doMock('@reduxjs/toolkit', () => ({ configureStore }));
    vi.doMock('@/lib/authStorage', () => ({
      clearAuthState: vi.fn(),
      loadAuthState: vi.fn(() => null),
      persistAuthState,
      selectPersistableAuth,
    }));
    vi.doMock('../reducer', () => ({ default: vi.fn((state = {}) => state) }));
    vi.doMock('@/constants', () => ({ DEV_ENV: false }));

    await import('../store');

    // Same auth reference -> early return (line 57).
    subscribers[0]();
    expect(persistAuthState).not.toHaveBeenCalled();

    // New reference but identical serialized payload -> no persist (line 75).
    stateRef.current = { auth: { token: 'same' } };
    subscribers[0]();
    expect(persistAuthState).not.toHaveBeenCalled();
  });

  it('subscriber clears once then skips clearAuthState when nothing remains persisted', async () => {
    const subscribers = [];
    // Begin with a token so lastPersistedAuth starts as a non-null string.
    const stateRef = { current: { auth: { token: 'initial' } } };
    const fakeStore = {
      getState: vi.fn(() => stateRef.current),
      subscribe: vi.fn((cb) => {
        subscribers.push(cb);
        return vi.fn();
      }),
    };

    const configureStore = vi.fn(() => fakeStore);
    const clearAuthState = vi.fn();
    const selectPersistableAuth = vi.fn((auth) => ({ token: auth?.token ?? null }));

    vi.doMock('@reduxjs/toolkit', () => ({ configureStore }));
    vi.doMock('@/lib/authStorage', () => ({
      clearAuthState,
      loadAuthState: vi.fn(() => null),
      persistAuthState: vi.fn(),
      selectPersistableAuth,
    }));
    vi.doMock('../reducer', () => ({ default: vi.fn((state = {}) => state) }));
    vi.doMock('@/constants', () => ({ DEV_ENV: false }));

    await import('../store');

    // First change: token removed -> clears and sets lastPersistedAuth to null.
    stateRef.current = { auth: { token: null } };
    subscribers[0]();
    expect(clearAuthState).toHaveBeenCalledTimes(1);

    // Second change: still no token, lastPersistedAuth already null -> skip clear.
    stateRef.current = { auth: { token: null, other: 1 } };
    subscribers[0]();
    expect(clearAuthState).toHaveBeenCalledTimes(1);
  });
});

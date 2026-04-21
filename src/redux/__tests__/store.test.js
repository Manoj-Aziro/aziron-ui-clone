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
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearAuthState,
  loadAuthState,
  persistAuthState,
  selectPersistableAuth,
} from './authStorage';

const sampleAuthState = {
  token: 'token-1',
  refreshToken: 'refresh-1',
  expiresAt: '2026-03-11T00:00:00Z',
  user: { id: '1', name: 'Aziro' },
  ignoredField: 'ignore-me',
};

describe('authStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('selects the persistable auth shape', () => {
    expect(selectPersistableAuth(sampleAuthState)).toEqual({
      token: 'token-1',
      refreshToken: 'refresh-1',
      expiresAt: '2026-03-11T00:00:00Z',
      user: { id: '1', name: 'Aziro' },
    });
  });

  it('persists and loads auth state', () => {
    persistAuthState(sampleAuthState);

    expect(loadAuthState()).toMatchObject({
      token: 'token-1',
      refreshToken: 'refresh-1',
      isAuthenticated: true,
    });
  });

  it('clears auth state when token is missing', () => {
    persistAuthState({ token: null });
    expect(loadAuthState()).toBeUndefined();

    persistAuthState(sampleAuthState);
    clearAuthState();
    expect(loadAuthState()).toBeUndefined();
  });
});

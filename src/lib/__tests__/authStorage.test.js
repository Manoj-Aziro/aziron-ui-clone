import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearAuthState,
  loadAuthState,
  persistAuthState,
  selectPersistableAuth,
} from '../authStorage';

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

  it('loads persisted auth state stored with API field names', () => {
    window.localStorage.setItem(
      'aziron-auth',
      JSON.stringify({
        access_token: 'token-2',
        refresh_token: 'refresh-2',
        expires_at: '2027-01-01T00:00:00Z',
        user: { id: '2' },
      })
    );

    expect(loadAuthState()).toMatchObject({
      token: 'token-2',
      refreshToken: 'refresh-2',
      expiresAt: '2027-01-01T00:00:00Z',
      user: { id: '2' },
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

  it('returns undefined when persisted value is not an object', () => {
    window.localStorage.setItem('aziron-auth', JSON.stringify('bad-shape'));
    expect(loadAuthState()).toBeUndefined();
  });

  it('handles JSON parse failures while loading', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.localStorage.setItem('aziron-auth', '{broken-json');

    expect(loadAuthState()).toBeUndefined();
    expect(warnSpy).toHaveBeenCalled();
  });

  it('handles localStorage set failures while persisting', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    persistAuthState(sampleAuthState);

    expect(setItemSpy).toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
  });

  it('handles localStorage remove failures while clearing', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const removeItemSpy = vi.spyOn(window.localStorage, 'removeItem').mockImplementation(() => {
      throw new Error('remove failed');
    });

    clearAuthState();

    expect(removeItemSpy).toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
  });
});

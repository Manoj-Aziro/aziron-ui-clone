import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mocks } = vi.hoisted(() => ({
  mocks: {
    getVaultValue: vi.fn(),
    getCachedValue: vi.fn(),
    setCachedValue: vi.fn(),
    hasCachedValue: vi.fn(),
    clearVaultCache: vi.fn(),
    invalidateVaultCache: vi.fn(),
  },
}));

vi.mock('@/services/apiService', () => ({
  getVaultValue: (...a) => mocks.getVaultValue(...a),
}));

vi.mock('@/utils/vault-cache', () => ({
  getCachedValue: (...a) => mocks.getCachedValue(...a),
  setCachedValue: (...a) => mocks.setCachedValue(...a),
  hasCachedValue: (...a) => mocks.hasCachedValue(...a),
  clearVaultCache: (...a) => mocks.clearVaultCache(...a),
  invalidateVaultCache: (...a) => mocks.invalidateVaultCache(...a),
}));

import { useVaultValue, clearVaultCache, invalidateVaultCache } from '../use-vault-value';

describe('useVaultValue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasCachedValue.mockReturnValue(false);
  });

  it('returns the default shape and does not fetch when disabled', () => {
    const { result } = renderHook(() => useVaultValue('KEY', false));
    expect(result.current).toEqual({ value: null, loading: false, error: false });
    expect(mocks.getVaultValue).not.toHaveBeenCalled();
  });

  it('does not fetch when key is falsy even if enabled', () => {
    renderHook(() => useVaultValue('', true));
    expect(mocks.getVaultValue).not.toHaveBeenCalled();
  });

  it('fetches and sets the value from the API when enabled and not cached', async () => {
    mocks.getVaultValue.mockResolvedValue({ data: { data: { value: 'secret' } } });
    const { result } = renderHook(() => useVaultValue('KEY', true));

    await waitFor(() => expect(result.current.value).toBe('secret'));
    expect(mocks.getVaultValue).toHaveBeenCalledWith('KEY');
    expect(mocks.setCachedValue).toHaveBeenCalledWith('KEY', 'secret');
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('defaults to empty string when API response has no value', async () => {
    mocks.getVaultValue.mockResolvedValue({});
    const { result } = renderHook(() => useVaultValue('KEY', true));

    await waitFor(() => expect(result.current.value).toBe(''));
    expect(mocks.setCachedValue).toHaveBeenCalledWith('KEY', '');
  });

  it('reads from cache without calling the API', async () => {
    mocks.hasCachedValue.mockReturnValue(true);
    mocks.getCachedValue.mockReturnValue('cached-value');

    const { result } = renderHook(() => useVaultValue('KEY', true));

    await waitFor(() => expect(result.current.value).toBe('cached-value'));
    expect(mocks.getVaultValue).not.toHaveBeenCalled();
    expect(mocks.getCachedValue).toHaveBeenCalledWith('KEY');
  });

  it('sets error state when the API rejects', async () => {
    mocks.getVaultValue.mockRejectedValue(new Error('denied'));
    const { result } = renderHook(() => useVaultValue('KEY', true));

    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.value).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('skips state updates when unmounted before the API resolves', async () => {
    let resolveFetch;
    mocks.getVaultValue.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );
    const { result, unmount } = renderHook(() => useVaultValue('KEY', true));
    unmount();
    resolveFetch({ data: { data: { value: 'late' } } });
    await Promise.resolve();
    await Promise.resolve();
    // value should never have been applied; setCachedValue not called on inactive hook
    expect(result.current.value).toBeNull();
    expect(mocks.setCachedValue).not.toHaveBeenCalled();
  });

  it('skips cached state update when unmounted before the microtask runs', async () => {
    mocks.hasCachedValue.mockReturnValue(true);
    mocks.getCachedValue.mockReturnValue('cached');
    const { result, unmount } = renderHook(() => useVaultValue('KEY', true));
    unmount();
    await Promise.resolve();
    await Promise.resolve();
    expect(result.current.value).toBeNull();
  });

  it('re-exports cache utilities for backward compatibility', () => {
    clearVaultCache();
    invalidateVaultCache('K');
    expect(mocks.clearVaultCache).toHaveBeenCalled();
    expect(mocks.invalidateVaultCache).toHaveBeenCalledWith('K');
  });
});

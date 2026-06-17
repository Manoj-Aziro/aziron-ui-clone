import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';

// Mock the API service so we control vault fetches.
vi.mock('@/services/apiService', () => ({
  getVaultValue: vi.fn(),
}));

// Mock the cache module so each branch (hit/miss, set) is controllable and
// so the real re-exports can be asserted to be wired through.
vi.mock('@/utils/vault-cache', () => ({
  getCachedValue: vi.fn(),
  setCachedValue: vi.fn(),
  hasCachedValue: vi.fn(),
  clearVaultCache: vi.fn(),
  invalidateVaultCache: vi.fn(),
}));

import {
  useVaultValue,
  clearVaultCache,
  invalidateVaultCache,
} from '../use-vault-value';
import { getVaultValue } from '@/services/apiService';
import {
  getCachedValue,
  setCachedValue,
  hasCachedValue,
} from '@/utils/vault-cache';

describe('useVaultValue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasCachedValue.mockReturnValue(false);
    getCachedValue.mockReturnValue(null);
    getVaultValue.mockResolvedValue({ data: { data: { value: 'secret' } } });
  });

  it('re-exports cache utilities for backward compatibility', () => {
    expect(typeof clearVaultCache).toBe('function');
    expect(typeof invalidateVaultCache).toBe('function');
  });

  it('returns initial state and does not fetch when disabled', async () => {
    const { result } = renderHook(() => useVaultValue('my-key', false));

    expect(result.current).toEqual({ value: null, loading: false, error: false });

    await act(async () => {
      await Promise.resolve();
    });

    expect(getVaultValue).not.toHaveBeenCalled();
    expect(hasCachedValue).not.toHaveBeenCalled();
  });

  it('does not fetch when enabled but key is empty', async () => {
    const { result } = renderHook(() => useVaultValue('', true));

    await act(async () => {
      await Promise.resolve();
    });

    expect(getVaultValue).not.toHaveBeenCalled();
    expect(result.current.value).toBeNull();
  });

  it('uses the cached value when one exists (cache hit branch)', async () => {
    hasCachedValue.mockReturnValue(true);
    getCachedValue.mockReturnValue('cached-secret');

    const { result } = renderHook(() => useVaultValue('cached-key', true));

    await waitFor(() => {
      expect(result.current.value).toBe('cached-secret');
    });

    expect(hasCachedValue).toHaveBeenCalledWith('cached-key');
    expect(getCachedValue).toHaveBeenCalledWith('cached-key');
    expect(getVaultValue).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(false);
  });

  it('fetches from API on cache miss and caches the result', async () => {
    const { result } = renderHook(() => useVaultValue('api-key', true));

    await waitFor(() => {
      expect(result.current.value).toBe('secret');
    });

    expect(getVaultValue).toHaveBeenCalledWith('api-key');
    expect(setCachedValue).toHaveBeenCalledWith('api-key', 'secret');
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('defaults to empty string when the response is missing nested value', async () => {
    getVaultValue.mockResolvedValue({});

    const { result } = renderHook(() => useVaultValue('empty-key', true));

    await waitFor(() => {
      expect(getVaultValue).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(setCachedValue).toHaveBeenCalledWith('empty-key', '');
    });

    expect(result.current.value).toBe('');
    expect(result.current.error).toBe(false);
  });

  it('sets error and clears value when the API call rejects', async () => {
    getVaultValue.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useVaultValue('bad-key', true));

    await waitFor(() => {
      expect(result.current.error).toBe(true);
    });

    expect(result.current.value).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(setCachedValue).not.toHaveBeenCalled();
  });

  it('only attempts the fetch once across re-renders with the same key', async () => {
    const { result, rerender } = renderHook(
      ({ k, e }) => useVaultValue(k, e),
      { initialProps: { k: 'once-key', e: true } },
    );

    await waitFor(() => {
      expect(result.current.value).toBe('secret');
    });

    expect(getVaultValue).toHaveBeenCalledTimes(1);

    rerender({ k: 'once-key', e: true });
    await act(async () => {
      await Promise.resolve();
    });

    expect(getVaultValue).toHaveBeenCalledTimes(1);
  });

  it('re-attempts the fetch when the key changes', async () => {
    const { result, rerender } = renderHook(
      ({ k }) => useVaultValue(k, true),
      { initialProps: { k: 'key-a' } },
    );

    await waitFor(() => {
      expect(getVaultValue).toHaveBeenCalledWith('key-a');
    });

    getVaultValue.mockResolvedValue({ data: { data: { value: 'value-b' } } });
    rerender({ k: 'key-b' });

    await waitFor(() => {
      expect(getVaultValue).toHaveBeenCalledWith('key-b');
    });
    await waitFor(() => {
      expect(result.current.value).toBe('value-b');
    });

    expect(getVaultValue).toHaveBeenCalledTimes(2);
  });

  it('resets the fetch guard when enabled flips back to false', async () => {
    const { result, rerender } = renderHook(
      ({ e }) => useVaultValue('toggle-key', e),
      { initialProps: { e: true } },
    );

    await waitFor(() => {
      expect(result.current.value).toBe('secret');
    });
    expect(getVaultValue).toHaveBeenCalledTimes(1);

    rerender({ e: false });
    await act(async () => {
      await Promise.resolve();
    });

    getVaultValue.mockResolvedValue({ data: { data: { value: 'again' } } });
    rerender({ e: true });

    await waitFor(() => {
      expect(getVaultValue).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(result.current.value).toBe('again');
    });
  });

  it('does not update state after unmount on a cache hit (isActive cleanup)', async () => {
    hasCachedValue.mockReturnValue(true);
    getCachedValue.mockReturnValue('cached-after-unmount');

    const { result, unmount } = renderHook(() =>
      useVaultValue('unmount-cache', true),
    );

    unmount();
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.value).toBeNull();
  });

  it('does not update state after unmount on an API fetch (isActive cleanup)', async () => {
    let resolveFetch;
    getVaultValue.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const { result, unmount } = renderHook(() =>
      useVaultValue('unmount-api', true),
    );

    await act(async () => {
      await Promise.resolve();
    });
    unmount();

    await act(async () => {
      resolveFetch({ data: { data: { value: 'late' } } });
      await Promise.resolve();
    });

    expect(result.current.value).toBeNull();
    expect(setCachedValue).not.toHaveBeenCalled();
  });
});

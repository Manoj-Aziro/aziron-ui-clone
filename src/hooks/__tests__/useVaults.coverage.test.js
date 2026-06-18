import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';

// Mock the API service so we control vault fetches.
vi.mock('@/services/apiService', () => ({
  getVaults: vi.fn(),
}));

import { useVaults } from '../useVaults';
import { getVaults } from '@/services/apiService';

describe('useVaults', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getVaults.mockResolvedValue({
      data: { data: { env_variables: [] } },
    });
  });

  it('exposes the expected state shape and a refetch function', async () => {
    const { result } = renderHook(() => useVaults());

    expect(typeof result.current.refetch).toBe('function');
    expect(Array.isArray(result.current.vaults)).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
  });

  it('fetches and populates vaults from the nested env_variables response', async () => {
    const vaultList = [
      { key: 'API_KEY', value: 'abc' },
      { key: 'TOKEN', value: 'xyz' },
    ];
    getVaults.mockResolvedValue({
      data: { data: { env_variables: vaultList } },
    });

    const { result } = renderHook(() => useVaults());

    // Starts loading.
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.vaults).toEqual(vaultList);
    });

    expect(getVaults).toHaveBeenCalledTimes(1);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('defaults to an empty array when env_variables is missing', async () => {
    getVaults.mockResolvedValue({ data: { data: {} } });

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.vaults).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('defaults to an empty array when the response is entirely empty', async () => {
    getVaults.mockResolvedValue({});

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.vaults).toEqual([]);
  });

  it('falls back to an empty array when env_variables is not an array', async () => {
    getVaults.mockResolvedValue({
      data: { data: { env_variables: { not: 'an-array' } } },
    });

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.vaults).toEqual([]);
  });

  it('sets the error message from the rejected error', async () => {
    getVaults.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.error).toBe('network down');
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.vaults).toEqual([]);
  });

  it('uses the default error message when the error has no message', async () => {
    // Reject with a value that has no `.message` property.
    getVaults.mockRejectedValue('boom');

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.error).toBe('Unable to load vaults');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('refetches on demand and clears a previous error', async () => {
    getVaults.mockRejectedValueOnce(new Error('first failure'));

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.error).toBe('first failure');
    });

    const refreshed = [{ key: 'NEW', value: '1' }];
    getVaults.mockResolvedValue({
      data: { data: { env_variables: refreshed } },
    });

    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.vaults).toEqual(refreshed);
    expect(getVaults).toHaveBeenCalledTimes(2);
  });

  it('does not update state after unmount (isMountedRef cleanup)', async () => {
    let resolveFetch;
    getVaults.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const { result, unmount } = renderHook(() => useVaults());

    // Let the effect run so the in-flight fetch is started.
    await act(async () => {
      await Promise.resolve();
    });

    unmount();

    await act(async () => {
      resolveFetch({
        data: { data: { env_variables: [{ key: 'LATE' }] } },
      });
      await Promise.resolve();
    });

    // State must remain at its pre-resolution value since the ref is false.
    expect(result.current.vaults).toEqual([]);
  });
});

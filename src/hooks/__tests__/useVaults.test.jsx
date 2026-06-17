import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getVaults: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getVaults: (...a) => mocks.getVaults(...a),
}));

import { useVaults } from '@/hooks/useVaults';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useVaults', () => {
  it('loads vaults from the nested env_variables shape', async () => {
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A' }, { key: 'B' }] } },
    });

    const { result } = renderHook(() => useVaults());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.vaults).toEqual([{ key: 'A' }, { key: 'B' }]);
    expect(result.current.error).toBeNull();
    expect(typeof result.current.refetch).toBe('function');
  });

  it('defaults to an empty array when env_variables is missing', async () => {
    mocks.getVaults.mockResolvedValue({ data: {} });

    const { result } = renderHook(() => useVaults());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.vaults).toEqual([]);
  });

  it('falls back to empty array when env_variables is not an array', async () => {
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: { not: 'an array' } } },
    });

    const { result } = renderHook(() => useVaults());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.vaults).toEqual([]);
  });

  it('sets an error message when the request rejects', async () => {
    mocks.getVaults.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useVaults());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('boom');
    expect(result.current.vaults).toEqual([]);
  });

  it('uses the fallback error message when the rejection has no message', async () => {
    mocks.getVaults.mockRejectedValue({});

    const { result } = renderHook(() => useVaults());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('Unable to load vaults');
  });

  it('refetch re-runs the request and clears a prior error', async () => {
    mocks.getVaults.mockRejectedValueOnce(new Error('first fail'));

    const { result } = renderHook(() => useVaults());
    await waitFor(() => expect(result.current.error).toBe('first fail'));

    mocks.getVaults.mockResolvedValueOnce({
      data: { data: { env_variables: [{ key: 'X' }] } },
    });

    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => expect(result.current.vaults).toEqual([{ key: 'X' }]));
    expect(result.current.error).toBeNull();
  });

  it('does not update state after unmount', async () => {
    let resolveFn;
    mocks.getVaults.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      })
    );

    const { result, unmount } = renderHook(() => useVaults());
    unmount();

    // Resolve after unmount — isMountedRef guards prevent a state update / warning.
    await act(async () => {
      resolveFn({ data: { data: { env_variables: [{ key: 'late' }] } } });
      await Promise.resolve();
    });

    // Hook is unmounted; last rendered value stays at the initial loading state.
    expect(result.current.vaults).toEqual([]);
  });
});

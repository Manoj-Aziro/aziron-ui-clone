import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getVaultValue } from '@/services/apiService';
import { getCachedValue, hasCachedValue, setCachedValue } from '@/utils/vault-cache';

import { useVaultValue } from '../use-vault-value';

vi.mock('@/services/apiService', () => ({
  getVaultValue: vi.fn(),
}));

vi.mock('@/utils/vault-cache', () => ({
  getCachedValue: vi.fn(),
  setCachedValue: vi.fn(),
  hasCachedValue: vi.fn(),
  clearVaultCache: vi.fn(),
  invalidateVaultCache: vi.fn(),
}));

describe('useVaultValue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hasCachedValue).mockReturnValue(false);
  });

  it('returns cached value when available and skips API fetch', async () => {
    vi.mocked(hasCachedValue).mockReturnValue(true);
    vi.mocked(getCachedValue).mockReturnValue('cached-secret');

    const { result } = renderHook(() => useVaultValue('OPENAI_API_KEY', true));

    await waitFor(() => {
      expect(result.current.value).toBe('cached-secret');
    });

    expect(getVaultValue).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(false);
  });

  it('fetches from API, stores cache, and handles missing nested value', async () => {
    vi.mocked(hasCachedValue).mockReturnValue(false);
    vi.mocked(getVaultValue)
      .mockResolvedValueOnce({ data: { data: { value: 'fresh-secret' } } })
      .mockResolvedValueOnce({ data: {} });

    const first = renderHook(() => useVaultValue('FOO', true));
    await waitFor(() => {
      expect(first.result.current.value).toBe('fresh-secret');
    });

    expect(first.result.current.value).toBe('fresh-secret');
    expect(setCachedValue).toHaveBeenCalledWith('FOO', 'fresh-secret');

    const second = renderHook(() => useVaultValue('BAR', true));
    await waitFor(() => {
      expect(second.result.current.value).toBe('');
    });

    expect(second.result.current.value).toBe('');
  });

  it('reports API failures and resets state when disabled', async () => {
    vi.mocked(hasCachedValue).mockReturnValue(false);
    vi.mocked(getVaultValue).mockRejectedValue(new Error('network down'));

    const { result, rerender } = renderHook(
      ({ keyName, enabled }) => useVaultValue(keyName, enabled),
      {
        initialProps: { keyName: 'ERR_KEY', enabled: true },
      }
    );

    await waitFor(() => {
      expect(result.current.error).toBe(true);
    });

    expect(result.current.error).toBe(true);
    expect(result.current.value).toBeNull();

    rerender({ keyName: 'ERR_KEY', enabled: false });
    rerender({ keyName: 'ERR_KEY', enabled: true });

    await waitFor(() => {
      expect(getVaultValue).toHaveBeenCalledTimes(2);
    });
  });

  it('does not fetch when key is empty', async () => {
    vi.mocked(hasCachedValue).mockReturnValue(false);

    renderHook(() => useVaultValue('', true));

    await act(async () => {
      await Promise.resolve();
    });

    expect(getVaultValue).not.toHaveBeenCalled();
  });
});

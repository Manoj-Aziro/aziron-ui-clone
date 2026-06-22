import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  getDiscoveryTools: vi.fn(),
  normalizeToolCategories: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getDiscoveryTools: (...args) => mocks.getDiscoveryTools(...args),
}));

vi.mock('@/utils/dashboard-data', () => ({
  normalizeToolCategories: (...args) => mocks.normalizeToolCategories(...args),
}));

import { useDiscoveryTools } from '../useDiscoveryTools';

describe('useDiscoveryTools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts in a loading state', () => {
    mocks.getDiscoveryTools.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useDiscoveryTools());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.toolCategories).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('loads and normalizes tool categories on success', async () => {
    const normalized = [{ id: 'cat1', tools: [] }];
    mocks.getDiscoveryTools.mockResolvedValue({ data: { data: ['raw'] } });
    mocks.normalizeToolCategories.mockReturnValue(normalized);

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mocks.normalizeToolCategories).toHaveBeenCalledWith(['raw']);
    expect(result.current.toolCategories).toEqual(normalized);
    expect(result.current.error).toBeNull();
  });

  it('handles a response missing nested data without throwing', async () => {
    mocks.getDiscoveryTools.mockResolvedValue({});
    mocks.normalizeToolCategories.mockReturnValue([]);

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mocks.normalizeToolCategories).toHaveBeenCalledWith(undefined);
    expect(result.current.toolCategories).toEqual([]);
  });

  it('sets an error message when the request rejects', async () => {
    mocks.getDiscoveryTools.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('network down');
    expect(result.current.toolCategories).toEqual([]);
  });

  it('falls back to a default message when the error has no message', async () => {
    mocks.getDiscoveryTools.mockRejectedValue({});

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('Unable to load tools');
  });
});

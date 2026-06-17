import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getDiscoveryToolsMock } = vi.hoisted(() => ({
  getDiscoveryToolsMock: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  __esModule: true,
  getDiscoveryTools: getDiscoveryToolsMock,
}));

import { useDiscoveryTools } from '../useDiscoveryTools';

describe('useDiscoveryTools', () => {
  beforeEach(() => {
    getDiscoveryToolsMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts in the loading state before the request resolves', () => {
    getDiscoveryToolsMock.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useDiscoveryTools());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.toolCategories).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('normalizes and exposes tool categories on success', async () => {
    getDiscoveryToolsMock.mockResolvedValue({
      data: {
        data: {
          data_tools: [
            { name: 'query_runner', description: 'Runs queries' },
            { name: '   ', description: 'blank name dropped' },
          ],
          empty_category: [],
          not_an_array: 'ignored',
        },
      },
    });

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.toolCategories).toHaveLength(1);
    expect(result.current.toolCategories[0]).toMatchObject({
      category: 'data_tools',
      tools: [
        expect.objectContaining({
          value: 'query_runner',
          description: 'Runs queries',
        }),
      ],
    });
  });

  it('returns an empty list when the response payload is missing', async () => {
    getDiscoveryToolsMock.mockResolvedValue({ data: {} });

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.toolCategories).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('sets the error message from the rejected error', async () => {
    getDiscoveryToolsMock.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('network down');
    expect(result.current.toolCategories).toEqual([]);
  });

  it('falls back to a default error message when error has no message', async () => {
    getDiscoveryToolsMock.mockRejectedValue({});

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('Unable to load tools');
  });

  it('does not update state after unmount (cleanup guard)', async () => {
    let resolveFn;
    getDiscoveryToolsMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      }),
    );

    const { result, unmount } = renderHook(() => useDiscoveryTools());

    unmount();
    resolveFn({ data: { data: { tools: [{ name: 'x' }] } } });

    // give the microtask queue a chance to flush
    await Promise.resolve();
    await Promise.resolve();

    // state remains at its initial (loading) snapshot, no update applied
    expect(result.current.toolCategories).toEqual([]);
  });
});

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ getAgents: vi.fn() }));

vi.mock('@/services/apiService', () => ({
  getAgents: (...a) => mocks.getAgents(...a),
}));

vi.mock('@/assets/png/download.png', () => ({ default: 'download.png' }));
vi.mock('@/assets/png/upload.png', () => ({ default: 'upload.png' }));

import { useAgents } from '../useAgents';

describe('useAgents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts in a loading state with an empty list', () => {
    mocks.getAgents.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAgents());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.agents).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('prepends mock input/output nodes to the fetched agents', async () => {
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'a1', name: 'Real Agent' }] });
    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.agents).toHaveLength(3);
    expect(result.current.agents.map((a) => a.id)).toEqual([
      'mock-input',
      'mock-output',
      'a1',
    ]);
    expect(result.current.error).toBeNull();
  });

  it('falls back to only mock nodes when response data is not an array', async () => {
    mocks.getAgents.mockResolvedValue({ data: null });
    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.agents.map((a) => a.id)).toEqual(['mock-input', 'mock-output']);
  });

  it('captures the error message on failure', async () => {
    mocks.getAgents.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('network down');
    expect(result.current.agents).toEqual([]);
  });

  it('uses a default error message when none is provided', async () => {
    mocks.getAgents.mockRejectedValue({});
    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('Unable to load agents');
  });

  it('ignores state updates after unmount', async () => {
    let resolveFn;
    mocks.getAgents.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      })
    );
    const { unmount, result } = renderHook(() => useAgents());
    unmount();
    resolveFn({ data: [{ id: 'late' }] });
    await Promise.resolve();
    // No assertion error/warning means the isMounted guard worked
    expect(result.current.agents).toEqual([]);
  });
});

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getAgentsMock } = vi.hoisted(() => ({
  getAgentsMock: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  __esModule: true,
  getAgents: getAgentsMock,
}));

vi.mock('@/assets/png/download.png', () => ({ default: 'download-icon-stub' }));
vi.mock('@/assets/png/upload.png', () => ({ default: 'upload-icon-stub' }));

import { useAgents } from '../useAgents';

describe('useAgents', () => {
  beforeEach(() => {
    getAgentsMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prepends mock input/output nodes to fetched agents on success', async () => {
    const injected = [
      { id: 'a1', name: 'Agent One', nodeType: 'agent' },
      { id: 'a2', name: 'Agent Two', nodeType: 'agent' },
    ];
    getAgentsMock.mockResolvedValue({ data: injected });

    const { result } = renderHook(() => useAgents());

    // starts loading
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(getAgentsMock).toHaveBeenCalledTimes(1);

    const { agents } = result.current;
    expect(agents).toHaveLength(4);

    // mock nodes come first
    expect(agents[0]).toMatchObject({
      id: 'mock-input',
      name: 'Input',
      nodeType: 'input',
      agentAvatar: { type: 'icon', icon: 'download-icon-stub', alt: 'Input' },
    });
    expect(agents[1]).toMatchObject({
      id: 'mock-output',
      name: 'Output',
      nodeType: 'output',
      agentAvatar: { type: 'icon', icon: 'upload-icon-stub', alt: 'Output' },
    });

    // injected agents follow
    expect(agents[2]).toEqual(injected[0]);
    expect(agents[3]).toEqual(injected[1]);
  });

  it('uses only the mock nodes when the response data is not an array', async () => {
    getAgentsMock.mockResolvedValue({ data: 'not-an-array' });

    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.agents).toHaveLength(2);
    expect(result.current.agents.map((a) => a.id)).toEqual([
      'mock-input',
      'mock-output',
    ]);
  });

  it('uses only the mock nodes when the response is empty/undefined', async () => {
    getAgentsMock.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.agents).toHaveLength(2);
    expect(result.current.agents.map((a) => a.id)).toEqual([
      'mock-input',
      'mock-output',
    ]);
  });

  it('sets the error message from the thrown error', async () => {
    getAgentsMock.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('boom');
    expect(result.current.agents).toEqual([]);
  });

  it('falls back to a default error message when the error has no message', async () => {
    getAgentsMock.mockRejectedValue({});

    const { result } = renderHook(() => useAgents());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('Unable to load agents');
    expect(result.current.agents).toEqual([]);
  });

  it('does not update state after unmount (cleanup guard)', async () => {
    let resolveFn;
    getAgentsMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFn = resolve;
        }),
    );

    const { result, unmount } = renderHook(() => useAgents());

    expect(result.current.isLoading).toBe(true);
    unmount();

    // resolve after unmount; the isMounted guard should prevent state updates
    resolveFn({ data: [{ id: 'late', name: 'Late' }] });
    await Promise.resolve();
    await Promise.resolve();

    // state retains pre-unmount values (no setAgents/setIsLoading after unmount)
    expect(result.current.isLoading).toBe(true);
    expect(result.current.agents).toEqual([]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useFileStatusPoller } from '../useFileStatusPoller';
import { checkFilesStatus } from '@/redux/thunks/fileThunk';
import { removeAgentUpload } from '@/lib/agentUploadStorage';

// ---- Mocks ------------------------------------------------------------------

const mockDispatch = vi.fn();

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));

vi.mock('@/redux/thunks/fileThunk', () => ({
  // Return an identifiable thunk action object so we can assert what was dispatched
  checkFilesStatus: vi.fn((arg) => ({ type: 'chat/checkFilesStatus', arg })),
}));

vi.mock('@/lib/agentUploadStorage', () => ({
  removeAgentUpload: vi.fn(),
}));

// ---- Helpers ----------------------------------------------------------------

const pollingFile = (overrides = {}) => ({
  id: 'idb-1',
  fileMetadataId: 'meta-1',
  status: 'processing',
  ...overrides,
});

// ---- Tests ------------------------------------------------------------------

describe('useFileStatusPoller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mockDispatch.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not poll when there are no files to poll', () => {
    renderHook(() => useFileStatusPoller('agent-1', [], { id: 'agent-1' }));

    vi.advanceTimersByTime(10000);

    expect(checkFilesStatus).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('ignores files without a fileMetadataId or in a terminal status', () => {
    const files = [
      { id: 'a', fileMetadataId: null, status: 'processing' },
      { id: 'b', fileMetadataId: 'meta-b', status: 'completed' },
      { id: 'c', fileMetadataId: 'meta-c', status: 'error' },
    ];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }));

    vi.advanceTimersByTime(10000);

    expect(checkFilesStatus).not.toHaveBeenCalled();
  });

  it('starts polling on an interval for in-progress files', async () => {
    const files = [pollingFile({ fileMetadataId: 'meta-1' })];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 4000));

    // No poll until the first interval elapses
    expect(checkFilesStatus).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });

    expect(checkFilesStatus).toHaveBeenCalledTimes(1);
    expect(checkFilesStatus).toHaveBeenCalledWith({
      agentId: 'agent-1',
      fileMetadataIds: ['meta-1'],
      agent: { id: 'agent-1' },
    });
    expect(mockDispatch).toHaveBeenCalledTimes(1);

    // Continues polling each interval
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(3);
  });

  it('respects a custom interval', async () => {
    const files = [pollingFile()];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(3);
  });

  it('does not dispatch when agentId is missing even if interval fires', async () => {
    const files = [pollingFile()];
    // No agentId -> poll() early-returns, but the interval still ticks
    renderHook(() => useFileStatusPoller(undefined, files, { id: 'agent-1' }, 1000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(checkFilesStatus).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('swallows dispatch errors (handled by rejected reducer)', async () => {
    mockDispatch.mockRejectedValueOnce(new Error('network down'));
    const files = [pollingFile()];

    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000));

    // Should not throw despite the rejected dispatch
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mockDispatch).toHaveBeenCalledTimes(1);

    // Polling continues normally after the swallowed error
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  it('stops polling when files reach a terminal state (rerender)', async () => {
    const inProgress = [pollingFile()];
    const { rerender } = renderHook(
      ({ files }) => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000),
      { initialProps: { files: inProgress } }
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);

    // File completes -> no more files to poll -> interval cleared
    rerender({ files: [pollingFile({ status: 'completed' })] });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    // No additional polls after completion
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);
  });

  it('removes IDB records for files that reach a terminal state', async () => {
    const files = [
      { id: 'idb-done', fileMetadataId: 'm-1', status: 'completed' },
      { id: 'idb-err', fileMetadataId: 'm-2', status: 'error' },
      { id: 'idb-busy', fileMetadataId: 'm-3', status: 'processing' },
    ];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }));

    // The IDB-cleanup effect runs synchronously during the commit phase
    expect(removeAgentUpload).toHaveBeenCalledTimes(2);
    expect(removeAgentUpload).toHaveBeenCalledWith('idb-done');
    expect(removeAgentUpload).toHaveBeenCalledWith('idb-err');
    expect(removeAgentUpload).not.toHaveBeenCalledWith('idb-busy');
  });

  it('does not touch IDB when agentId is missing', () => {
    const files = [{ id: 'idb-done', fileMetadataId: 'm-1', status: 'completed' }];
    renderHook(() => useFileStatusPoller(undefined, files, { id: 'agent-1' }));

    expect(removeAgentUpload).not.toHaveBeenCalled();
  });

  it('skips IDB removal for terminal files without an id', () => {
    const files = [{ id: null, fileMetadataId: 'm-1', status: 'completed' }];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }));

    expect(removeAgentUpload).not.toHaveBeenCalled();
  });

  it('cleans up the interval on unmount', async () => {
    const clearSpy = vi.spyOn(global, 'clearInterval');
    const files = [pollingFile()];
    const { unmount } = renderHook(() =>
      useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000)
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);

    unmount();
    expect(clearSpy).toHaveBeenCalled();

    // No further polls after unmount
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);
  });

  it('removes the visibilitychange listener on unmount', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const addSpy = vi.spyOn(document, 'addEventListener');
    const files = [pollingFile()];

    const { unmount } = renderHook(() =>
      useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000)
    );

    expect(addSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));

    unmount();
    expect(removeSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it('stops polling when the tab is hidden and resumes when visible', async () => {
    const files = [pollingFile()];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);

    // Hide the tab -> polling stops
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    // No polls while hidden
    expect(checkFilesStatus).toHaveBeenCalledTimes(1);

    // Show the tab again -> polling restarts
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenCalledTimes(2);
  });

  it('restarts polling when the set of file ids changes', async () => {
    const { rerender } = renderHook(
      ({ files }) => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 1000),
      { initialProps: { files: [pollingFile({ fileMetadataId: 'meta-1' })] } }
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileMetadataIds: ['meta-1'] })
    );

    // One file finishes, another enters -> id key changes -> effect re-runs
    rerender({ files: [pollingFile({ fileMetadataId: 'meta-2', id: 'idb-2' })] });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(checkFilesStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileMetadataIds: ['meta-2'] })
    );
  });
});

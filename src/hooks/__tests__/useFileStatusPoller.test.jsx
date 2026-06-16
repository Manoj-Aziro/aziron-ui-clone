import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => Promise.resolve()),
  checkFilesStatus: vi.fn((arg) => ({ type: 'files/check', payload: arg })),
  removeAgentUpload: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('@/redux/thunks/fileThunk', () => ({
  checkFilesStatus: (...args) => mocks.checkFilesStatus(...args),
}));

vi.mock('@/lib/agentUploadStorage', () => ({
  removeAgentUpload: (...args) => mocks.removeAgentUpload(...args),
}));

import { useFileStatusPoller } from '../useFileStatusPoller';

describe('useFileStatusPoller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dispatch.mockImplementation(() => Promise.resolve());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does nothing when there are no pollable files', () => {
    renderHook(() => useFileStatusPoller('agent-1', [], {}));
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('polls on an interval while a file is processing', () => {
    const files = [{ fileMetadataId: 'f1', status: 'processing' }];
    renderHook(() => useFileStatusPoller('agent-1', files, { id: 'agent-1' }, 4000));

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(mocks.checkFilesStatus).toHaveBeenCalledWith({
      agentId: 'agent-1',
      fileMetadataIds: ['f1'],
      agent: { id: 'agent-1' },
    });

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(mocks.dispatch).toHaveBeenCalledTimes(2);
  });

  it('skips dispatch when agentId is missing', () => {
    const files = [{ fileMetadataId: 'f1', status: 'uploading' }];
    renderHook(() => useFileStatusPoller('', files, {}, 1000));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('swallows dispatch errors', async () => {
    mocks.dispatch.mockImplementation(() => Promise.reject(new Error('boom')));
    const files = [{ fileMetadataId: 'f1', status: 'processing' }];
    renderHook(() => useFileStatusPoller('agent-1', files, {}, 1000));
    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('removes IDB records for terminal files', () => {
    const files = [
      { id: 'idb-1', fileMetadataId: 'f1', status: 'completed' },
      { id: 'idb-2', fileMetadataId: 'f2', status: 'error' },
      { id: 'idb-3', fileMetadataId: 'f3', status: 'processing' },
    ];
    renderHook(() => useFileStatusPoller('agent-1', files, {}));
    expect(mocks.removeAgentUpload).toHaveBeenCalledWith('idb-1');
    expect(mocks.removeAgentUpload).toHaveBeenCalledWith('idb-2');
    expect(mocks.removeAgentUpload).not.toHaveBeenCalledWith('idb-3');
  });

  it('does not touch IDB without an agentId', () => {
    const files = [{ id: 'idb-1', fileMetadataId: 'f1', status: 'completed' }];
    renderHook(() => useFileStatusPoller('', files, {}));
    expect(mocks.removeAgentUpload).not.toHaveBeenCalled();
  });

  it('stops polling on unmount', () => {
    const files = [{ fileMetadataId: 'f1', status: 'processing' }];
    const { unmount } = renderHook(() =>
      useFileStatusPoller('agent-1', files, {}, 1000)
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const callsBefore = mocks.dispatch.mock.calls.length;
    unmount();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(mocks.dispatch.mock.calls.length).toBe(callsBefore);
  });

  it('pauses on tab hidden and resumes on visible via visibilitychange', () => {
    const files = [{ fileMetadataId: 'f1', status: 'processing' }];
    renderHook(() => useFileStatusPoller('agent-1', files, {}, 1000));

    const setVisibility = (state) => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    };

    act(() => {
      setVisibility('hidden');
      vi.advanceTimersByTime(3000);
    });
    expect(mocks.dispatch).not.toHaveBeenCalled();

    act(() => {
      setVisibility('visible');
      vi.advanceTimersByTime(1000);
    });
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('restarts the interval when the set of file ids changes', () => {
    const { rerender } = renderHook(
      ({ files }) => useFileStatusPoller('agent-1', files, {}, 1000),
      { initialProps: { files: [{ fileMetadataId: 'f1', status: 'processing' }] } }
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(mocks.checkFilesStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileMetadataIds: ['f1'] })
    );

    rerender({ files: [{ fileMetadataId: 'f2', status: 'uploaded' }] });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(mocks.checkFilesStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileMetadataIds: ['f2'] })
    );
  });
});

import { renderHook, act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getFlowVersionsMock,
  getFlowVersionMock,
  dispatchMock,
  setFlowExecutionSnapshotMock,
  normalizeFlowVersionOptionsMock,
  unwrapFlowResponseMock,
  toastMock,
} = vi.hoisted(() => ({
  getFlowVersionsMock: vi.fn(),
  getFlowVersionMock: vi.fn(),
  dispatchMock: vi.fn(),
  // setFlowExecutionSnapshot is an action creator; return an identifiable object.
  setFlowExecutionSnapshotMock: vi.fn((payload) => ({
    type: 'flowChat/setFlowExecutionSnapshot',
    payload,
  })),
  normalizeFlowVersionOptionsMock: vi.fn(),
  unwrapFlowResponseMock: vi.fn(),
  toastMock: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/services/apiService', () => ({
  __esModule: true,
  getFlowVersions: getFlowVersionsMock,
  getFlowVersion: getFlowVersionMock,
}));

vi.mock('@/hooks/useRedux', () => ({
  __esModule: true,
  useAppDispatch: () => dispatchMock,
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  __esModule: true,
  setFlowExecutionSnapshot: setFlowExecutionSnapshotMock,
}));

// NOTE: the source imports '../normalizers' / '../utils' relative to the hooks
// dir, which resolves to src/components/flow-builder/{normalizers,utils}. Mock
// via the alias path so the interception matches the source's resolved module.
vi.mock('@/components/flow-builder/normalizers', () => ({
  __esModule: true,
  normalizeFlowVersionOptions: normalizeFlowVersionOptionsMock,
}));

vi.mock('@/components/flow-builder/utils', () => ({
  __esModule: true,
  unwrapFlowResponse: unwrapFlowResponseMock,
}));

vi.mock('sonner', () => ({
  __esModule: true,
  toast: toastMock,
}));

import { useFlowVersions } from '../useFlowVersions';

const makeProps = (overrides = {}) => {
  const setSelectedVersion = vi.fn();
  const hydrateFlowData = vi.fn(() => true);
  return {
    props: {
      flowId: 'flow-1',
      selectedVersion: null,
      setSelectedVersion,
      hydrateFlowData,
      loadedFlowRawRef: { current: null },
      onSelectedVersionChange: undefined,
      ...overrides,
    },
    setSelectedVersion: overrides.setSelectedVersion ?? setSelectedVersion,
    hydrateFlowData: overrides.hydrateFlowData ?? hydrateFlowData,
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  // Silence noisy console.error from intentional error-path tests.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // Sensible defaults
  normalizeFlowVersionOptionsMock.mockReturnValue([
    { value: '3', label: 'v3' },
    { value: '2', label: 'v2' },
    { value: '1', label: 'v1' },
  ]);
  getFlowVersionsMock.mockResolvedValue({ data: [{ version: 3 }, { version: 2 }, { version: 1 }] });
  getFlowVersionMock.mockResolvedValue({ data: { nodes: [], connections: [] } });
  unwrapFlowResponseMock.mockImplementation((p) => p);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useFlowVersions - version list fetching', () => {
  it('returns the expected API surface', () => {
    const { props } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));

    expect(result.current).toEqual(
      expect.objectContaining({
        availableVersions: expect.any(Array),
        isVersionLoading: expect.any(Boolean),
        handleVersionChange: expect.any(Function),
        refreshVersions: expect.any(Function),
      })
    );
  });

  it('does not fetch and clears available versions when flowId is missing', async () => {
    const { props } = makeProps({ flowId: null });
    const { result } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(result.current.availableVersions).toEqual([]);
    });
    expect(getFlowVersionsMock).not.toHaveBeenCalled();
  });

  it('fetches versions on mount and selects the latest available version', async () => {
    const { props, setSelectedVersion } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(result.current.availableVersions.length).toBe(3);
    });

    expect(getFlowVersionsMock).toHaveBeenCalledWith('flow-1');
    // The setter is called with an updater fn; it computes the selected version.
    expect(setSelectedVersion).toHaveBeenCalledTimes(1);
    const updater = setSelectedVersion.mock.calls[0][0];
    // previousVersion null -> first option value
    expect(updater(null)).toBe('3');
    await waitFor(() => {
      expect(result.current.isVersionLoading).toBe(false);
    });
  });

  it('keeps the previously selected version when it still exists in the new list', async () => {
    const { props, setSelectedVersion } = makeProps();
    renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(setSelectedVersion).toHaveBeenCalled();
    });
    const updater = setSelectedVersion.mock.calls[0][0];
    // previousVersion 2 exists (as String('2') === '2') -> keep it
    expect(updater(2)).toBe(2);
    // previousVersion 99 does not exist -> fall back to first option
    expect(updater('99')).toBe('3');
  });

  it('uses response directly when response.data is absent', async () => {
    getFlowVersionsMock.mockResolvedValue([{ version: 1 }]);
    const { props } = makeProps();
    renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(normalizeFlowVersionOptionsMock).toHaveBeenCalled();
    });
    // Called with response (no .data) -> the array itself
    expect(normalizeFlowVersionOptionsMock).toHaveBeenCalledWith([{ version: 1 }]);
  });

  it('does not select a version when normalized list is empty', async () => {
    normalizeFlowVersionOptionsMock.mockReturnValue([]);
    const { props, setSelectedVersion } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(getFlowVersionsMock).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(result.current.isVersionLoading).toBe(false);
    });
    expect(result.current.availableVersions).toEqual([]);
    expect(setSelectedVersion).not.toHaveBeenCalled();
  });

  it('handles fetch failure by clearing versions and warning', async () => {
    getFlowVersionsMock.mockRejectedValue(new Error('boom'));
    const { props, setSelectedVersion } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(toastMock.warning).toHaveBeenCalledWith(
        'Flow versions are unavailable right now. Using latest flow definition.'
      );
    });
    expect(result.current.availableVersions).toEqual([]);
    expect(setSelectedVersion).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(result.current.isVersionLoading).toBe(false);
    });
  });

  it('refreshVersions triggers a refetch', async () => {
    const { props } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(getFlowVersionsMock).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.refreshVersions();
    });

    await waitFor(() => {
      expect(getFlowVersionsMock).toHaveBeenCalledTimes(2);
    });
  });

  it('aborts state updates when unmounted before fetch resolves', async () => {
    let resolveFetch;
    getFlowVersionsMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );
    const { props, setSelectedVersion } = makeProps();
    const { unmount } = renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(getFlowVersionsMock).toHaveBeenCalled();
    });
    unmount();

    await act(async () => {
      resolveFetch({ data: [{ version: 1 }] });
      await Promise.resolve();
    });

    // isMounted guard prevents the selection update after unmount.
    expect(setSelectedVersion).not.toHaveBeenCalled();
  });
});

describe('useFlowVersions - onSelectedVersionChange notification', () => {
  it('notifies parent with the current selected version', async () => {
    const onSelectedVersionChange = vi.fn();
    const { props } = makeProps({ selectedVersion: '2', onSelectedVersionChange });
    renderHook(() => useFlowVersions(props));

    await waitFor(() => {
      expect(onSelectedVersionChange).toHaveBeenCalledWith('2');
    });
  });

  it('does not throw when onSelectedVersionChange is not a function', async () => {
    const { props } = makeProps({ onSelectedVersionChange: undefined });
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => {
      expect(result.current.availableVersions.length).toBe(3);
    });
    // No assertion needed beyond no throw.
    expect(result.current.handleVersionChange).toBeInstanceOf(Function);
  });
});

describe('useFlowVersions - handleVersionChange', () => {
  it('does nothing when flowId is missing', async () => {
    const { props } = makeProps({ flowId: null });
    const { result } = renderHook(() => useFlowVersions(props));

    await act(async () => {
      await result.current.handleVersionChange('2');
    });

    expect(getFlowVersionMock).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('does nothing when nextVersion is falsy', async () => {
    const { props } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleVersionChange('');
    });

    expect(getFlowVersionMock).not.toHaveBeenCalled();
  });

  it('clears execution snapshot, loads the version, hydrates and sets selection on success', async () => {
    const flowPayload = { nodes: [{ id: 'n1' }], connections: [] };
    unwrapFlowResponseMock.mockReturnValue(flowPayload);
    getFlowVersionMock.mockResolvedValue({ data: flowPayload });
    const { props, hydrateFlowData, setSelectedVersion } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());
    setSelectedVersion.mockClear();

    await act(async () => {
      await result.current.handleVersionChange(2);
    });

    expect(setFlowExecutionSnapshotMock).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: 'flow-1',
        executionId: null,
        flowStatus: 'idle',
      })
    );
    expect(dispatchMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'flowChat/setFlowExecutionSnapshot' })
    );
    expect(getFlowVersionMock).toHaveBeenCalledWith('flow-1', 2);
    expect(hydrateFlowData).toHaveBeenCalledWith(flowPayload, {
      showSuccessToast: true,
      selectedVersionOverride: 2,
    });
    expect(setSelectedVersion).toHaveBeenCalledWith('2');
    await waitFor(() => expect(result.current.isVersionLoading).toBe(false));
  });

  it('does not set selection when hydrateFlowData returns falsy', async () => {
    const flowPayload = { nodes: [], connections: [] };
    unwrapFlowResponseMock.mockReturnValue(flowPayload);
    getFlowVersionMock.mockResolvedValue({ data: flowPayload });
    const hydrateFlowData = vi.fn(() => false);
    const { props, setSelectedVersion } = makeProps({ hydrateFlowData });
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());
    setSelectedVersion.mockClear();

    await act(async () => {
      await result.current.handleVersionChange('2');
    });

    expect(hydrateFlowData).toHaveBeenCalled();
    expect(setSelectedVersion).not.toHaveBeenCalled();
  });

  it('errors when payload is not a full flow definition (no nodes array)', async () => {
    unwrapFlowResponseMock.mockReturnValue({ notNodes: true });
    getFlowVersionMock.mockResolvedValue({ data: { notNodes: true } });
    const { props, hydrateFlowData } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleVersionChange('2');
    });

    expect(toastMock.error).toHaveBeenCalledWith(
      'Selected version does not include a full flow definition.'
    );
    expect(hydrateFlowData).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.isVersionLoading).toBe(false));
  });

  it('errors when unwrapped payload is null/falsy', async () => {
    unwrapFlowResponseMock.mockReturnValue(null);
    getFlowVersionMock.mockResolvedValue({ data: null });
    const { props, hydrateFlowData } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleVersionChange('2');
    });

    expect(toastMock.error).toHaveBeenCalledWith(
      'Selected version does not include a full flow definition.'
    );
    expect(hydrateFlowData).not.toHaveBeenCalled();
  });

  it('uses response directly when response.data is absent in handleVersionChange', async () => {
    const flowPayload = { nodes: [{ id: 'x' }] };
    getFlowVersionMock.mockResolvedValue(flowPayload);
    unwrapFlowResponseMock.mockReturnValue(flowPayload);
    const { props } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleVersionChange('5');
    });

    expect(unwrapFlowResponseMock).toHaveBeenCalledWith(flowPayload);
  });

  it('handles a thrown error during version load', async () => {
    getFlowVersionMock.mockRejectedValue(new Error('load failed'));
    const { props, hydrateFlowData } = makeProps();
    const { result } = renderHook(() => useFlowVersions(props));
    await waitFor(() => expect(getFlowVersionsMock).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleVersionChange('2');
    });

    expect(toastMock.error).toHaveBeenCalledWith('Failed to load selected flow version');
    expect(hydrateFlowData).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.isVersionLoading).toBe(false));
  });
});

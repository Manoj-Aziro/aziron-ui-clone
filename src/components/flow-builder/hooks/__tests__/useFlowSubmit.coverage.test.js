import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks ---------------------------------------------------------------

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/apiService', () => ({
  createFlow: vi.fn(),
}));

vi.mock('../../utils', () => ({
  buildBackendFlowPayload: vi.fn(),
}));

const dispatchMock = vi.fn();
vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setPageMode: (mode) => ({ type: 'flowBuilder/setPageMode', payload: mode }),
}));

import { toast } from 'sonner';
import { createFlow } from '@/services/apiService';
import { buildBackendFlowPayload } from '../../utils';
import { useFlowSubmit } from '../useFlowSubmit';

// --- Helpers -------------------------------------------------------------

function makeProps(overrides = {}) {
  return {
    nodes: [{ id: 'n1' }],
    edges: [{ id: 'e1' }],
    flowMetadata: { name: 'My Flow' },
    onSubmit: undefined,
    selectedVersion: 'v1',
    flowId: 'flow-123',
    refreshVersions: vi.fn(),
    setSelectedVersion: vi.fn(),
    setHasUnsavedChanges: vi.fn(),
    baselineFlowStateRef: { current: null },
    loadedFlowRawRef: { current: { id: 'src-flow' } },
    ...overrides,
  };
}

const FAKE_PAYLOAD = { id: 'payload', name: 'My Flow' };

beforeEach(() => {
  buildBackendFlowPayload.mockReturnValue(FAKE_PAYLOAD);
});

afterEach(() => {
  vi.clearAllMocks();
});

// --- Tests ---------------------------------------------------------------

describe('useFlowSubmit - return shape', () => {
  it('returns handleUpdate, handleSaveVersion, and submitFlow', () => {
    const { result } = renderHook(() => useFlowSubmit(makeProps()));
    expect(typeof result.current.handleUpdate).toBe('function');
    expect(typeof result.current.handleSaveVersion).toBe('function');
    expect(typeof result.current.submitFlow).toBe('function');
  });
});

describe('useFlowSubmit - onSubmit path', () => {
  it('calls onSubmit with payload and context, updates baseline, clears unsaved, switches to view', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(false);
    });

    expect(returned).toBe(true);
    expect(buildBackendFlowPayload).toHaveBeenCalledWith({
      nodes: props.nodes,
      edges: props.edges,
      flowMetadata: props.flowMetadata,
      sourceFlow: props.loadedFlowRawRef.current,
    });
    expect(onSubmit).toHaveBeenCalledWith(FAKE_PAYLOAD, {
      saveAsNewVersion: false,
      selectedVersion: 'v1',
    });
    expect(props.baselineFlowStateRef.current).toBe(JSON.stringify(FAKE_PAYLOAD));
    expect(props.setHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setPageMode',
      payload: 'view',
    });
    // No new-version side effects when saveAsNewVersion is false
    expect(props.setSelectedVersion).not.toHaveBeenCalled();
    expect(props.refreshVersions).not.toHaveBeenCalled();
    // createFlow should NOT be called when onSubmit is provided
    expect(createFlow).not.toHaveBeenCalled();
  });

  it('refreshes versions and resets selected version when saveAsNewVersion + flowId', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit, flowId: 'flow-abc' });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(true);
    });

    expect(returned).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith(FAKE_PAYLOAD, {
      saveAsNewVersion: true,
      selectedVersion: 'v1',
    });
    expect(props.setSelectedVersion).toHaveBeenCalledWith(null);
    expect(props.refreshVersions).toHaveBeenCalledTimes(1);
  });

  it('does NOT refresh versions when saveAsNewVersion is true but flowId is falsy', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit, flowId: null });
    const { result } = renderHook(() => useFlowSubmit(props));

    await act(async () => {
      await result.current.submitFlow(true);
    });

    expect(props.setSelectedVersion).not.toHaveBeenCalled();
    expect(props.refreshVersions).not.toHaveBeenCalled();
  });

  it('uses flowMetadataOverride when provided', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit });
    const override = { name: 'Override Name' };
    const { result } = renderHook(() => useFlowSubmit(props));

    await act(async () => {
      await result.current.submitFlow(false, override);
    });

    expect(buildBackendFlowPayload).toHaveBeenCalledWith({
      nodes: props.nodes,
      edges: props.edges,
      flowMetadata: override,
      sourceFlow: props.loadedFlowRawRef.current,
    });
  });
});

describe('useFlowSubmit - fallback createFlow path', () => {
  it('calls createFlow, updates baseline, clears unsaved, shows success toast', async () => {
    createFlow.mockResolvedValue({ data: { id: 'created' } });
    const props = makeProps({ onSubmit: undefined });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(false);
    });

    expect(returned).toBe(true);
    expect(createFlow).toHaveBeenCalledWith(FAKE_PAYLOAD);
    expect(props.baselineFlowStateRef.current).toBe(JSON.stringify(FAKE_PAYLOAD));
    expect(props.setHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith('Flow submitted successfully!');
    // dispatch / version refresh are only part of onSubmit path
    expect(dispatchMock).not.toHaveBeenCalled();
    expect(props.refreshVersions).not.toHaveBeenCalled();
  });
});

describe('useFlowSubmit - error handling', () => {
  it('returns false and shows response.data.message on error from onSubmit', async () => {
    const err = { response: { data: { message: 'Server rejected it' } } };
    const onSubmit = vi.fn().mockRejectedValue(err);
    const props = makeProps({ onSubmit });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(false);
    });

    expect(returned).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Server rejected it');
    // baseline/unsaved should not be touched on failure
    expect(props.setHasUnsavedChanges).not.toHaveBeenCalled();
  });

  it('falls back to error.message when no response data message', async () => {
    createFlow.mockRejectedValue(new Error('Network down'));
    const props = makeProps({ onSubmit: undefined });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(false);
    });

    expect(returned).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Network down');
  });

  it('falls back to generic message when error has neither response nor message', async () => {
    createFlow.mockRejectedValue({});
    const props = makeProps({ onSubmit: undefined });
    const { result } = renderHook(() => useFlowSubmit(props));

    let returned;
    await act(async () => {
      returned = await result.current.submitFlow(false);
    });

    expect(returned).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Failed to submit flow');
  });
});

describe('useFlowSubmit - convenience handlers', () => {
  it('handleUpdate calls submitFlow with saveAsNewVersion=false', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit });
    const { result } = renderHook(() => useFlowSubmit(props));

    await act(async () => {
      await result.current.handleUpdate();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      FAKE_PAYLOAD,
      expect.objectContaining({ saveAsNewVersion: false })
    );
    expect(props.setSelectedVersion).not.toHaveBeenCalled();
  });

  it('handleSaveVersion calls submitFlow with saveAsNewVersion=true', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onSubmit, flowId: 'flow-xyz' });
    const { result } = renderHook(() => useFlowSubmit(props));

    await act(async () => {
      await result.current.handleSaveVersion();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      FAKE_PAYLOAD,
      expect.objectContaining({ saveAsNewVersion: true })
    );
    expect(props.setSelectedVersion).toHaveBeenCalledWith(null);
    expect(props.refreshVersions).toHaveBeenCalledTimes(1);
  });
});

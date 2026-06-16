import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

const createFlowMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/apiService', () => ({ createFlow: createFlowMock }));

vi.mock('../../utils', () => ({
  buildBackendFlowPayload: vi.fn(() => ({ payload: 'built' })),
}));

const dispatchMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useRedux', () => ({ useAppDispatch: () => dispatchMock }));
vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setPageMode: (m) => ({ type: 'setPageMode', payload: m }),
}));

import { useFlowSubmit } from '../useFlowSubmit';

const NODES = [{ id: 'n1' }];
const EDGES = [];
const META = { name: 'Flow' };

function setup(overrides = {}) {
  const refreshVersions = vi.fn();
  const setSelectedVersion = vi.fn();
  const setHasUnsavedChanges = vi.fn();
  const baselineFlowStateRef = { current: null };
  const loadedFlowRawRef = { current: { id: 'raw' } };
  const hook = renderHook(() =>
    useFlowSubmit({
      nodes: NODES,
      edges: EDGES,
      flowMetadata: META,
      onSubmit: overrides.onSubmit,
      selectedVersion: '2',
      flowId: 'flow-1',
      refreshVersions,
      setSelectedVersion,
      setHasUnsavedChanges,
      baselineFlowStateRef,
      loadedFlowRawRef,
      ...overrides,
    })
  );
  return { hook, refreshVersions, setSelectedVersion, setHasUnsavedChanges, baselineFlowStateRef };
}

describe('useFlowSubmit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createFlowMock.mockResolvedValue({});
  });

  it('calls onSubmit, clears unsaved flag and switches to view mode', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    const { hook, setHasUnsavedChanges, baselineFlowStateRef } = setup({ onSubmit });
    const result = await hook.result.current.submitFlow(false);
    expect(result).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith(
      { payload: 'built' },
      { saveAsNewVersion: false, selectedVersion: '2' }
    );
    expect(setHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'setPageMode', payload: 'view' });
    expect(baselineFlowStateRef.current).toBe(JSON.stringify({ payload: 'built' }));
  });

  it('refreshes versions when saving as new version with flowId', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    const { hook, refreshVersions, setSelectedVersion } = setup({ onSubmit });
    await hook.result.current.handleSaveVersion();
    expect(setSelectedVersion).toHaveBeenCalledWith(null);
    expect(refreshVersions).toHaveBeenCalled();
  });

  it('does not refresh versions when no flowId', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    const { hook, refreshVersions } = setup({ onSubmit, flowId: null });
    await hook.result.current.submitFlow(true);
    expect(refreshVersions).not.toHaveBeenCalled();
  });

  it('falls back to createFlow when no onSubmit provided', async () => {
    const { hook, setHasUnsavedChanges } = setup({ onSubmit: undefined });
    const result = await hook.result.current.handleUpdate();
    expect(createFlowMock).toHaveBeenCalledWith({ payload: 'built' });
    expect(setHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(toastMock.success).toHaveBeenCalledWith('Flow submitted successfully!');
    expect(result).toBe(true);
  });

  it('handles errors and surfaces response message', async () => {
    const onSubmit = vi.fn().mockRejectedValue({ response: { data: { message: 'boom' } } });
    const { hook } = setup({ onSubmit });
    const result = await hook.result.current.submitFlow(false);
    expect(result).toBe(false);
    expect(toastMock.error).toHaveBeenCalledWith('boom');
  });

  it('falls back to error.message then generic text', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('netfail'));
    const { hook } = setup({ onSubmit });
    await hook.result.current.submitFlow(false);
    expect(toastMock.error).toHaveBeenCalledWith('netfail');

    toastMock.error.mockClear();
    const onSubmit2 = vi.fn().mockRejectedValue({});
    const { hook: hook2 } = setup({ onSubmit: onSubmit2 });
    await hook2.result.current.submitFlow(false);
    expect(toastMock.error).toHaveBeenCalledWith('Failed to submit flow');
  });

  it('uses flowMetadataOverride when provided', async () => {
    const { buildBackendFlowPayload } = await import('../../utils');
    const onSubmit = vi.fn().mockResolvedValue();
    const { hook } = setup({ onSubmit });
    await hook.result.current.submitFlow(false, { name: 'Override' });
    expect(buildBackendFlowPayload).toHaveBeenCalledWith(
      expect.objectContaining({ flowMetadata: { name: 'Override' } })
    );
  });
});

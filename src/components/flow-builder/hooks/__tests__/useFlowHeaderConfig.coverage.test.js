import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toastMock } = vi.hoisted(() => ({
  toastMock: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  __esModule: true,
  toast: toastMock,
}));

import { useFlowHeaderConfig } from '../useFlowHeaderConfig';

function makeProps(overrides = {}) {
  return {
    onHeaderConfigChange: vi.fn(),
    flowMetadata: { name: 'My Flow' },
    setFlowMetadata: vi.fn(),
    isFlowHydrationLoading: false,
    flowId: 'flow-1',
    flowVisibility: 'private',
    flowReadOnly: false,
    flowVersionLabel: 'v1',
    availableVersions: [{ id: 'a' }, { id: 'b' }],
    selectedVersion: 'a',
    handleVersionChange: vi.fn(),
    isVersionLoading: false,
    isExecuting: false,
    flowExecutionStatus: 'idle',
    onExecute: vi.fn(),
    handleExecuteFlow: vi.fn(),
    handleUpdate: vi.fn(),
    handleSaveVersion: vi.fn(),
    hasUnsavedChanges: false,
    pageMode: 'view',
    canEnterEditMode: true,
    onDiscardChanges: vi.fn(),
    ...overrides,
  };
}

describe('useFlowHeaderConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns initial editing state derived from flow metadata name', () => {
    const props = makeProps();
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    expect(result.current.isEditingFlowName).toBe(false);
    expect(result.current.editingFlowName).toBe('My Flow');
    expect(typeof result.current.setEditingFlowName).toBe('function');
  });

  it('invokes onHeaderConfigChange with the full config object on mount', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ onHeaderConfigChange });

    renderHook(() => useFlowHeaderConfig(props));

    expect(onHeaderConfigChange).toHaveBeenCalledTimes(1);
    const cfg = onHeaderConfigChange.mock.calls[0][0];
    expect(cfg).toMatchObject({
      flowId: 'flow-1',
      flowName: 'My Flow',
      flowVisibility: 'private',
      flowReadOnly: false,
      isFlowHydrationLoading: false,
      isEditMode: true,
      flowVersionLabel: 'v1',
      versions: props.availableVersions,
      selectedVersion: 'a',
      onVersionChange: props.handleVersionChange,
      isVersionLoading: false,
      isExecuting: false,
      flowExecutionStatus: 'idle',
      isExecuteDisabled: false,
      onExecuteFlow: props.handleExecuteFlow,
      onSubmit: props.handleUpdate,
      onSaveVersion: props.handleSaveVersion,
      isSaveVersionDisabled: false,
      isEditingFlowName: false,
      editingFlowName: 'My Flow',
      hasUnsavedChanges: false,
      pageMode: 'view',
      canEnterEditMode: true,
      onDiscardChanges: props.onDiscardChanges,
    });
    // Function handles are wired through.
    expect(typeof cfg.onEditingFlowNameChange).toBe('function');
    expect(typeof cfg.onFlowNameKeyDown).toBe('function');
    expect(typeof cfg.onFlowNameSave).toBe('function');
    expect(typeof cfg.onFlowNameCancel).toBe('function');
    expect(typeof cfg.onFlowNameEdit).toBe('function');
  });

  it('does not throw when onHeaderConfigChange is not a function', () => {
    const props = makeProps({ onHeaderConfigChange: undefined });
    expect(() =>
      renderHook(() => useFlowHeaderConfig(props))
    ).not.toThrow();
  });

  it('marks isEditMode false and isSaveVersionDisabled true when flowId is falsy', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ flowId: '', onHeaderConfigChange });

    renderHook(() => useFlowHeaderConfig(props));

    const cfg = onHeaderConfigChange.mock.calls[0][0];
    expect(cfg.isEditMode).toBe(false);
    expect(cfg.isSaveVersionDisabled).toBe(true);
  });

  it('sets isExecuteDisabled true only when both onExecute and handleExecuteFlow are absent', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({
      onExecute: undefined,
      handleExecuteFlow: undefined,
      onHeaderConfigChange,
    });

    renderHook(() => useFlowHeaderConfig(props));

    const cfg = onHeaderConfigChange.mock.calls[0][0];
    expect(cfg.isExecuteDisabled).toBe(true);
    expect(cfg.onExecuteFlow).toBeUndefined();
  });

  it('keeps isExecuteDisabled false when only onExecute is present', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({
      onExecute: vi.fn(),
      handleExecuteFlow: undefined,
      onHeaderConfigChange,
    });

    renderHook(() => useFlowHeaderConfig(props));

    const cfg = onHeaderConfigChange.mock.calls[0][0];
    expect(cfg.isExecuteDisabled).toBe(false);
  });

  it('uses default values for visibility/readOnly/unsaved/pageMode/canEnterEditMode when omitted', () => {
    const onHeaderConfigChange = vi.fn();
    // Omit the defaulted props entirely.
    const props = {
      onHeaderConfigChange,
      flowMetadata: { name: 'Defaults Flow' },
      setFlowMetadata: vi.fn(),
      isFlowHydrationLoading: false,
      flowId: 'flow-x',
      flowVersionLabel: 'v1',
      availableVersions: [],
      selectedVersion: null,
      handleVersionChange: vi.fn(),
      isVersionLoading: false,
      isExecuting: false,
      flowExecutionStatus: 'idle',
      onExecute: vi.fn(),
      handleExecuteFlow: vi.fn(),
      handleUpdate: vi.fn(),
      handleSaveVersion: vi.fn(),
      onDiscardChanges: vi.fn(),
    };

    renderHook(() => useFlowHeaderConfig(props));

    const cfg = onHeaderConfigChange.mock.calls[0][0];
    expect(cfg.flowVisibility).toBe('private');
    expect(cfg.flowReadOnly).toBe(false);
    expect(cfg.hasUnsavedChanges).toBe(false);
    expect(cfg.pageMode).toBe('view');
    expect(cfg.canEnterEditMode).toBe(true);
  });

  it('handleFlowNameEdit enters editing mode and resets editing name to metadata name', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    // Mutate editing name first, then ensure edit() resets to metadata name.
    act(() => {
      result.current.setEditingFlowName('scratch');
    });
    expect(result.current.editingFlowName).toBe('scratch');

    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameEdit();
    });

    expect(result.current.isEditingFlowName).toBe(true);
    expect(result.current.editingFlowName).toBe('My Flow');
  });

  it('handleFlowNameSave commits the new name via setFlowMetadata and toasts success', () => {
    const setFlowMetadata = vi.fn();
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ setFlowMetadata, onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    act(() => {
      result.current.setEditingFlowName('Renamed Flow');
    });

    let cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameEdit();
    });

    cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      // Re-set editing name because edit() reset it to metadata name.
      result.current.setEditingFlowName('Renamed Flow');
    });

    cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameSave();
    });

    expect(setFlowMetadata).toHaveBeenCalledTimes(1);
    const updater = setFlowMetadata.mock.calls[0][0];
    expect(updater({ name: 'old', other: 1 })).toEqual({
      name: 'Renamed Flow',
      other: 1,
    });
    expect(result.current.isEditingFlowName).toBe(false);
    expect(toastMock.success).toHaveBeenCalledWith('Flow name updated');
  });

  it('handleFlowNameCancel restores metadata name and exits edit mode', () => {
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    let cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameEdit();
    });
    act(() => {
      result.current.setEditingFlowName('discard me');
    });
    expect(result.current.isEditingFlowName).toBe(true);
    expect(result.current.editingFlowName).toBe('discard me');

    cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameCancel();
    });

    expect(result.current.isEditingFlowName).toBe(false);
    expect(result.current.editingFlowName).toBe('My Flow');
  });

  it('handleFlowNameKeyDown saves on Enter', () => {
    const setFlowMetadata = vi.fn();
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ setFlowMetadata, onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    let cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameEdit();
    });
    act(() => {
      result.current.setEditingFlowName('Enter Name');
    });

    cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameKeyDown({ key: 'Enter' });
    });

    expect(setFlowMetadata).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith('Flow name updated');
    expect(result.current.isEditingFlowName).toBe(false);
  });

  it('handleFlowNameKeyDown cancels on Escape', () => {
    const setFlowMetadata = vi.fn();
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ setFlowMetadata, onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    let cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameEdit();
    });
    act(() => {
      result.current.setEditingFlowName('changed');
    });

    cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameKeyDown({ key: 'Escape' });
    });

    expect(setFlowMetadata).not.toHaveBeenCalled();
    expect(result.current.isEditingFlowName).toBe(false);
    expect(result.current.editingFlowName).toBe('My Flow');
  });

  it('handleFlowNameKeyDown ignores other keys', () => {
    const setFlowMetadata = vi.fn();
    const onHeaderConfigChange = vi.fn();
    const props = makeProps({ setFlowMetadata, onHeaderConfigChange });
    const { result } = renderHook(() => useFlowHeaderConfig(props));

    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => {
      cfg.onFlowNameKeyDown({ key: 'a' });
    });

    expect(setFlowMetadata).not.toHaveBeenCalled();
    expect(result.current.isEditingFlowName).toBe(false);
  });

  it('re-runs onHeaderConfigChange when a dependency changes', () => {
    const onHeaderConfigChange = vi.fn();
    const { rerender } = renderHook((p) => useFlowHeaderConfig(p), {
      initialProps: makeProps({ onHeaderConfigChange, isExecuting: false }),
    });

    expect(onHeaderConfigChange).toHaveBeenCalledTimes(1);

    rerender(makeProps({ onHeaderConfigChange, isExecuting: true }));

    expect(onHeaderConfigChange).toHaveBeenCalledTimes(2);
    expect(onHeaderConfigChange.mock.calls.at(-1)[0].isExecuting).toBe(true);
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const toastMock = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { useFlowHeaderConfig } from '../useFlowHeaderConfig';

// Hoist stable object/array props so effect deps don't change every render (avoids loops).
const FLOW_META = { name: 'My Flow' };
const VERSIONS = [{ id: 'v1' }];

function setup(overrides = {}) {
  const onHeaderConfigChange = vi.fn();
  const setFlowMetadata = vi.fn();
  const hook = renderHook(() =>
    useFlowHeaderConfig({
      onHeaderConfigChange,
      flowMetadata: FLOW_META,
      setFlowMetadata,
      isFlowHydrationLoading: false,
      flowId: 'flow-1',
      flowVisibility: 'private',
      flowReadOnly: false,
      flowVersionLabel: 'v1',
      availableVersions: VERSIONS,
      selectedVersion: 'v1',
      handleVersionChange: vi.fn(),
      isVersionLoading: false,
      isExecuting: false,
      flowExecutionStatus: 'idle',
      onExecute: null,
      handleExecuteFlow: vi.fn(),
      handleUpdate: vi.fn(),
      handleSaveVersion: vi.fn(),
      hasUnsavedChanges: false,
      pageMode: 'view',
      canEnterEditMode: true,
      onDiscardChanges: vi.fn(),
      ...overrides,
    })
  );
  return { hook, onHeaderConfigChange, setFlowMetadata };
}

describe('useFlowHeaderConfig', () => {
  beforeEach(() => vi.clearAllMocks());

  it('invokes onHeaderConfigChange with the assembled config', () => {
    const { onHeaderConfigChange } = setup();
    expect(onHeaderConfigChange).toHaveBeenCalled();
    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    expect(cfg.flowId).toBe('flow-1');
    expect(cfg.flowName).toBe('My Flow');
    expect(cfg.isEditMode).toBe(true);
    expect(cfg.isSaveVersionDisabled).toBe(false);
    expect(cfg.isExecuteDisabled).toBe(false);
  });

  it('marks execute disabled when no execute handlers', () => {
    const { onHeaderConfigChange } = setup({ onExecute: null, handleExecuteFlow: null });
    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    expect(cfg.isExecuteDisabled).toBe(true);
  });

  it('marks save-version disabled and not edit-mode when no flowId', () => {
    const { onHeaderConfigChange } = setup({ flowId: null });
    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    expect(cfg.isSaveVersionDisabled).toBe(true);
    expect(cfg.isEditMode).toBe(false);
  });

  it('does nothing when onHeaderConfigChange is not a function', () => {
    expect(() => setup({ onHeaderConfigChange: undefined })).not.toThrow();
  });

  it('edit -> save flow name updates metadata and toasts', () => {
    const { hook, setFlowMetadata, onHeaderConfigChange } = setup();
    act(() => hook.result.current.setEditingFlowName('Renamed'));
    const cfg = onHeaderConfigChange.mock.calls.at(-1)[0];
    act(() => cfg.onFlowNameEdit());
    act(() => {
      const latest = onHeaderConfigChange.mock.calls.at(-1)[0];
      latest.onEditingFlowNameChange('Renamed');
    });
    act(() => {
      const latest = onHeaderConfigChange.mock.calls.at(-1)[0];
      latest.onFlowNameSave();
    });
    expect(setFlowMetadata).toHaveBeenCalled();
    const updater = setFlowMetadata.mock.calls[0][0];
    expect(updater({ name: 'x', other: 1 })).toEqual({ name: 'Renamed', other: 1 });
    expect(toastMock.success).toHaveBeenCalledWith('Flow name updated');
    expect(hook.result.current.isEditingFlowName).toBe(false);
  });

  it('cancel resets editing name', () => {
    const { hook, onHeaderConfigChange } = setup();
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameEdit());
    expect(hook.result.current.isEditingFlowName).toBe(true);
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameCancel());
    expect(hook.result.current.isEditingFlowName).toBe(false);
    expect(hook.result.current.editingFlowName).toBe('My Flow');
  });

  it('Enter key saves and Escape key cancels', () => {
    const { hook, onHeaderConfigChange, setFlowMetadata } = setup();
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameEdit());
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameKeyDown({ key: 'Enter' }));
    expect(setFlowMetadata).toHaveBeenCalled();

    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameEdit());
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameKeyDown({ key: 'Escape' }));
    expect(hook.result.current.isEditingFlowName).toBe(false);
  });

  it('ignores other keys in keydown', () => {
    const { hook, onHeaderConfigChange } = setup();
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameEdit());
    act(() => onHeaderConfigChange.mock.calls.at(-1)[0].onFlowNameKeyDown({ key: 'a' }));
    expect(hook.result.current.isEditingFlowName).toBe(true);
  });
});

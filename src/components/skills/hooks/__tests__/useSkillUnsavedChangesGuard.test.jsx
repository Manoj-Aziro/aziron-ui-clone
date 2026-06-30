import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useSkillUnsavedChangesGuard } from '@/components/skills/hooks/useSkillUnsavedChangesGuard';

describe('useSkillUnsavedChangesGuard', () => {
  it('registers a native beforeunload warning when there are unsaved changes', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const onSave = vi.fn();

    const { unmount } = renderHook(() =>
      useSkillUnsavedChangesGuard({
        hasUnsavedChanges: true,
        onSave,
        reloadMessage: 'Unsaved changes',
      })
    );

    const beforeUnloadHandler = addSpy.mock.calls.find(
      ([eventName]) => eventName === 'beforeunload'
    )?.[1];
    const event = {
      preventDefault: vi.fn(),
      returnValue: undefined,
    };

    expect(beforeUnloadHandler(event)).toBe('Unsaved changes');
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.returnValue).toBe('Unsaved changes');

    unmount();

    expect(removeSpy.mock.calls.some(([eventName]) => eventName === 'beforeunload')).toBe(true);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  it('lets users stay, discard, or save before continuing navigation', async () => {
    const navigate = vi.fn();
    const onSave = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() =>
      useSkillUnsavedChangesGuard({
        hasUnsavedChanges: true,
        onSave,
        reloadMessage: 'Unsaved changes',
      })
    );

    act(() => {
      result.current.requestNavigation(navigate);
    });

    expect(result.current.confirmOpen).toBe(true);

    act(() => {
      result.current.stay();
    });

    expect(result.current.confirmOpen).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    act(() => {
      result.current.requestNavigation(navigate);
      result.current.discardAndContinue();
    });

    expect(navigate).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.requestNavigation(navigate);
    });
    await act(async () => {
      await result.current.saveAndContinue();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it('opens the custom confirmation flow for keyboard reload shortcuts', () => {
    const onSave = vi.fn();
    const { result } = renderHook(() =>
      useSkillUnsavedChangesGuard({
        hasUnsavedChanges: true,
        onSave,
        reloadMessage: 'Unsaved changes',
      })
    );
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: 'r',
    });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(result.current.confirmOpen).toBe(true);
  });
});

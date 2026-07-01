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

  describe('browser back/forward blocking', () => {
    it('opens the dialog and restores the URL when browser back is pressed', () => {
      const pushStateSpy = vi.spyOn(window.history, 'pushState');

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: true,
          onSave: vi.fn(),
          reloadMessage: 'Unsaved changes',
        })
      );

      expect(result.current.confirmOpen).toBe(false);

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current.confirmOpen).toBe(true);
      expect(pushStateSpy).toHaveBeenCalled();

      pushStateSpy.mockRestore();
    });

    it('does nothing when there are no unsaved changes', () => {
      const pushStateSpy = vi.spyOn(window.history, 'pushState');

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: false,
          onSave: vi.fn(),
          reloadMessage: 'Unsaved changes',
        })
      );

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current.confirmOpen).toBe(false);
      expect(pushStateSpy).not.toHaveBeenCalled();

      pushStateSpy.mockRestore();
    });

    it('calls history.go(-1) when the user discards after browser back', () => {
      const goSpy = vi.spyOn(window.history, 'go');
      const pushStateSpy = vi.spyOn(window.history, 'pushState');

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: true,
          onSave: vi.fn(),
          reloadMessage: 'Unsaved changes',
        })
      );

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      act(() => {
        result.current.discardAndContinue();
      });

      expect(goSpy).toHaveBeenCalledWith(-1);
      expect(result.current.confirmOpen).toBe(false);

      goSpy.mockRestore();
      pushStateSpy.mockRestore();
    });

    it('saves then calls history.go(-1) when the user saves before continuing', async () => {
      const goSpy = vi.spyOn(window.history, 'go');
      const pushStateSpy = vi.spyOn(window.history, 'pushState');
      const onSave = vi.fn().mockResolvedValue(true);

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: true,
          onSave,
          reloadMessage: 'Unsaved changes',
        })
      );

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      await act(async () => {
        await result.current.saveAndContinue();
      });

      expect(onSave).toHaveBeenCalledTimes(1);
      expect(goSpy).toHaveBeenCalledWith(-1);

      goSpy.mockRestore();
      pushStateSpy.mockRestore();
    });

    it('does not navigate when save fails', async () => {
      const goSpy = vi.spyOn(window.history, 'go');
      const onSave = vi.fn().mockResolvedValue(false);

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: true,
          onSave,
          reloadMessage: 'Unsaved changes',
        })
      );

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      await act(async () => {
        await result.current.saveAndContinue();
      });

      expect(goSpy).not.toHaveBeenCalled();

      goSpy.mockRestore();
    });

    it('suppresses the re-entrant popstate triggered by history.go(-1)', () => {
      const pushStateSpy = vi.spyOn(window.history, 'pushState');

      const { result } = renderHook(() =>
        useSkillUnsavedChangesGuard({
          hasUnsavedChanges: true,
          onSave: vi.fn(),
          reloadMessage: 'Unsaved changes',
        })
      );

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      // First popstate opened the dialog. Discard fires history.go(-1) which
      // would trigger another popstate — the skip flag must suppress it.
      act(() => {
        result.current.discardAndContinue();
      });

      const callsBefore = pushStateSpy.mock.calls.length;

      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      // No additional pushState call means the second popstate was skipped.
      expect(pushStateSpy.mock.calls.length).toBe(callsBefore);
      expect(result.current.confirmOpen).toBe(false);

      pushStateSpy.mockRestore();
    });
  });
});

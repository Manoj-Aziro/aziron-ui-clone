import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { useClipboard } from '../use-clipboard';

// Mock the toast library used by the hook
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { toast } from 'sonner';

describe('useClipboard', () => {
  let originalClipboard;
  let originalExecCommand;

  beforeEach(() => {
    vi.useFakeTimers();
    originalClipboard = navigator.clipboard;
    originalExecCommand = document.execCommand;
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    // Restore navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
    document.execCommand = originalExecCommand;
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setClipboard(value) {
    Object.defineProperty(navigator, 'clipboard', {
      value,
      configurable: true,
      writable: true,
    });
  }

  it('returns the expected shape with default state', () => {
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
    const { result } = renderHook(() => useClipboard());

    expect(typeof result.current.copyToClipboard).toBe('function');
    expect(result.current.isCopied).toBe(false);
    expect(result.current.error).toBe(null);
  });

  it('copies text using the modern clipboard API and shows a success toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    let returnValue;
    await act(async () => {
      returnValue = await result.current.copyToClipboard('hello world');
    });

    expect(returnValue).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello world');
    expect(result.current.isCopied).toBe(true);
    expect(result.current.error).toBe(null);
    expect(toast.success).toHaveBeenCalledWith('Copied to clipboard');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('uses a custom success message', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text', {
        successMessage: 'Yay copied!',
      });
    });

    expect(toast.success).toHaveBeenCalledWith('Yay copied!');
  });

  it('does not show a toast when showToast is false (success path)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text', { showToast: false });
    });

    expect(result.current.isCopied).toBe(true);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('resets isCopied to false after the 2s timeout', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text');
    });

    expect(result.current.isCopied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Timer fired synchronously under fake timers; state should be reset
    expect(result.current.isCopied).toBe(false);
  });

  it('clears the existing timeout when copying twice in quick succession', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('first');
    });
    // Second copy should clear the timeout scheduled by the first copy
    await act(async () => {
      await result.current.copyToClipboard('second');
    });

    expect(clearSpy).toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(result.current.isCopied).toBe(true);
  });

  it('falls back to execCommand when the clipboard API is unavailable', async () => {
    setClipboard(undefined);
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;
    const appendSpy = vi.spyOn(document.body, 'appendChild');

    const { result } = renderHook(() => useClipboard());

    let returnValue;
    await act(async () => {
      returnValue = await result.current.copyToClipboard('fallback text');
    });

    expect(returnValue).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    // textarea was appended then removed -> no leftover in the DOM
    expect(appendSpy).toHaveBeenCalled();
    expect(document.querySelector('textarea')).toBeNull();
    expect(result.current.isCopied).toBe(true);
    expect(toast.success).toHaveBeenCalled();
  });

  it('throws and sets error when execCommand returns false (fallback failure)', async () => {
    setClipboard(undefined);
    document.execCommand = vi.fn().mockReturnValue(false);

    const { result } = renderHook(() => useClipboard());

    let returnValue;
    await act(async () => {
      returnValue = await result.current.copyToClipboard('bad');
    });

    expect(returnValue).toBe(false);
    expect(result.current.isCopied).toBe(false);
    expect(result.current.error).toBe('Copy command was unsuccessful');
    expect(toast.error).toHaveBeenCalledWith('Failed to copy');
    // textarea cleaned up even on failure
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('handles a rejected clipboard write and shows the error toast', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    let returnValue;
    await act(async () => {
      returnValue = await result.current.copyToClipboard('text');
    });

    expect(returnValue).toBe(false);
    expect(result.current.error).toBe('denied');
    expect(result.current.isCopied).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Failed to copy');
    expect(console.error).toHaveBeenCalled();
  });

  it('uses a custom error message and falls back to default when err.message is empty', async () => {
    const writeText = vi.fn().mockRejectedValue({}); // no message property
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text', {
        errorMessage: 'Custom failure',
      });
    });

    // err.message undefined -> error falls back to 'Failed to copy'
    expect(result.current.error).toBe('Failed to copy');
    expect(toast.error).toHaveBeenCalledWith('Custom failure');
  });

  it('does not show a toast when showToast is false (error path)', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('nope'));
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text', { showToast: false });
    });

    expect(result.current.error).toBe('nope');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('clears the pending timeout on unmount', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { result, unmount } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copyToClipboard('text');
    });

    clearSpy.mockClear();
    unmount();

    // The cleanup effect should clear the still-pending timeout
    expect(clearSpy).toHaveBeenCalled();
  });

  it('does not throw on unmount when no copy has occurred (no pending timeout)', () => {
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
    const { unmount } = renderHook(() => useClipboard());
    expect(() => unmount()).not.toThrow();
  });
});

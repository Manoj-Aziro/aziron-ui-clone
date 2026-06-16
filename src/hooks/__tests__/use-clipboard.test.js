import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { toastMock } = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('sonner', () => ({ toast: toastMock }));

import { useClipboard } from '../use-clipboard';

describe('useClipboard', () => {
  let originalClipboard;
  let originalExecCommand;

  beforeEach(() => {
    vi.clearAllMocks();
    originalClipboard = navigator.clipboard;
    originalExecCommand = document.execCommand;
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
    document.execCommand = originalExecCommand;
    vi.useRealTimers();
  });

  const setClipboard = (impl) => {
    Object.defineProperty(navigator, 'clipboard', {
      value: impl,
      configurable: true,
      writable: true,
    });
  };

  it('returns the expected shape', () => {
    setClipboard({ writeText: vi.fn().mockResolvedValue() });
    const { result } = renderHook(() => useClipboard());
    expect(result.current.isCopied).toBe(false);
    expect(result.current.error).toBeNull();
    expect(typeof result.current.copyToClipboard).toBe('function');
  });

  it('copies via the modern clipboard API and shows a success toast', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue();
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());

    let returned;
    await act(async () => {
      returned = await result.current.copyToClipboard('hello');
    });

    expect(returned).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(toastMock.success).toHaveBeenCalledWith('Copied to clipboard');
    expect(result.current.isCopied).toBe(true);

    // After 2s the copied flag resets.
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.isCopied).toBe(false);
  });

  it('honors custom messages and suppresses toast when showToast=false', async () => {
    const writeText = vi.fn().mockResolvedValue();
    setClipboard({ writeText });

    const { result } = renderHook(() => useClipboard());
    await act(async () => {
      await result.current.copyToClipboard('x', { showToast: false, successMessage: 'Done!' });
    });

    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('falls back to execCommand when clipboard API is unavailable', async () => {
    setClipboard(undefined);
    document.execCommand = vi.fn().mockReturnValue(true);

    const { result } = renderHook(() => useClipboard());

    let returned;
    await act(async () => {
      returned = await result.current.copyToClipboard('legacy-text');
    });

    expect(returned).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(result.current.isCopied).toBe(true);
  });

  it('returns false and sets error when execCommand fails', async () => {
    setClipboard(undefined);
    document.execCommand = vi.fn().mockReturnValue(false);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { result } = renderHook(() => useClipboard());

    let returned;
    await act(async () => {
      returned = await result.current.copyToClipboard('boom', { errorMessage: 'Nope' });
    });

    expect(returned).toBe(false);
    expect(result.current.isCopied).toBe(false);
    expect(result.current.error).toBe('Copy command was unsuccessful');
    expect(toastMock.error).toHaveBeenCalledWith('Nope');
    errSpy.mockRestore();
  });

  it('returns false and suppresses error toast on rejection when showToast=false', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { result } = renderHook(() => useClipboard());
    let returned;
    await act(async () => {
      returned = await result.current.copyToClipboard('x', { showToast: false });
    });

    expect(returned).toBe(false);
    expect(result.current.error).toBe('denied');
    expect(toastMock.error).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('clears a pending timeout when copying twice in a row', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue();
    setClipboard({ writeText });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { result } = renderHook(() => useClipboard());
    await act(async () => {
      await result.current.copyToClipboard('one');
    });
    await act(async () => {
      await result.current.copyToClipboard('two');
    });

    // Second copy clears the first scheduled timeout.
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  it('clears the timeout on unmount', async () => {
    vi.useFakeTimers();
    setClipboard({ writeText: vi.fn().mockResolvedValue() });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { result, unmount } = renderHook(() => useClipboard());
    await act(async () => {
      await result.current.copyToClipboard('one');
    });
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});

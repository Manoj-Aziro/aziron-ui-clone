import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toast } from 'sonner';

import { useClipboard } from '../use-clipboard';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('useClipboard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  it('copies with navigator clipboard API and resets copied state after timeout', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const { result } = renderHook(() => useClipboard());

    let copied;
    await act(async () => {
      copied = await result.current.copyToClipboard('hello world');
    });

    expect(copied).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello world');
    expect(toast.success).toHaveBeenCalledWith('Copied to clipboard');
    expect(result.current.isCopied).toBe(true);
    expect(result.current.error).toBeNull();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(result.current.isCopied).toBe(false);
  });

  it('uses document.execCommand fallback when clipboard API is unavailable', async () => {
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });

    const { result } = renderHook(() => useClipboard());

    let copied;
    await act(async () => {
      copied = await result.current.copyToClipboard('fallback text', {
        showToast: false,
      });
    });

    expect(copied).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('returns false and sets error state when copy fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Denied'));
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const { result } = renderHook(() => useClipboard());

    let copied;
    await act(async () => {
      copied = await result.current.copyToClipboard('secret', {
        errorMessage: 'Nope',
      });
    });

    expect(copied).toBe(false);
    expect(result.current.error).toBe('Denied');
    expect(result.current.isCopied).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Nope');
  });
});

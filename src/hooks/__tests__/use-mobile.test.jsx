import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useIsMobile } from '../use-mobile';

describe('useIsMobile', () => {
  it('returns true when window is below breakpoint and updates on media query changes', () => {
    const listeners = new Set();
    const addEventListener = vi.fn((_, cb) => listeners.add(cb));
    const removeEventListener = vi.fn((_, cb) => listeners.delete(cb));

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ addEventListener, removeEventListener }),
    });

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 600,
    });

    const { result, unmount } = renderHook(() => useIsMobile(768));

    expect(result.current).toBe(true);

    act(() => {
      window.innerWidth = 900;
      listeners.forEach((callback) => callback());
    });

    expect(result.current).toBe(false);

    unmount();
    expect(removeEventListener).toHaveBeenCalled();
  });
});

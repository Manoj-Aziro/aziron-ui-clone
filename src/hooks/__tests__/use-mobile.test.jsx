import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

import { useIsMobile } from '../use-mobile';

describe('useIsMobile', () => {
  let listeners;
  let originalMatchMedia;
  let originalInnerWidth;

  const setInnerWidth = (width) => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: width,
    });
  };

  beforeEach(() => {
    listeners = [];
    originalMatchMedia = window.matchMedia;
    originalInnerWidth = window.innerWidth;

    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: (_event, cb) => listeners.push(cb),
      removeEventListener: (_event, cb) => {
        listeners = listeners.filter((l) => l !== cb);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    setInnerWidth(originalInnerWidth);
  });

  it('returns true when innerWidth is below the default breakpoint', () => {
    setInnerWidth(500);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it('returns false when innerWidth is at or above the default breakpoint', () => {
    setInnerWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it('registers a matchMedia listener using the provided breakpoint', () => {
    setInnerWidth(900);
    renderHook(() => useIsMobile(1280));
    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 1279px)');
    expect(listeners.length).toBeGreaterThan(0);
  });

  it('updates the value when the matchMedia change handler fires', () => {
    setInnerWidth(1200);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    setInnerWidth(400);
    act(() => {
      listeners.forEach((cb) => cb());
    });
    expect(result.current).toBe(true);
  });

  it('removes the listener on unmount', () => {
    setInnerWidth(800);
    const { unmount } = renderHook(() => useIsMobile());
    expect(listeners.length).toBeGreaterThan(0);
    unmount();
    expect(listeners.length).toBe(0);
  });
});

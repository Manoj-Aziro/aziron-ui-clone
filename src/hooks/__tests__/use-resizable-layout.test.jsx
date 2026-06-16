import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import React from 'react';

import { useResizableLayout, ResizableLayoutContext } from '../use-resizable-layout';

describe('useResizableLayout', () => {
  it('returns the default context value when no provider is present', () => {
    const { result } = renderHook(() => useResizableLayout());
    expect(result.current).toEqual({
      rightRef: null,
      leftRef: null,
      setRightRef: null,
      setLeftRef: null,
      onToggle: null,
      setPreview: null,
      closePan: null,
      isFullWidth: null,
    });
  });

  it('returns the provided context value when wrapped in a provider', () => {
    const onToggle = () => {};
    const value = {
      rightRef: { current: 'r' },
      leftRef: { current: 'l' },
      setRightRef: () => {},
      setLeftRef: () => {},
      onToggle,
      setPreview: () => {},
      closePan: () => {},
      isFullWidth: true,
    };

    const wrapper = ({ children }) => (
      <ResizableLayoutContext.Provider value={value}>{children}</ResizableLayoutContext.Provider>
    );

    const { result } = renderHook(() => useResizableLayout(), { wrapper });
    expect(result.current).toBe(value);
    expect(result.current.isFullWidth).toBe(true);
    expect(result.current.onToggle).toBe(onToggle);
  });
});

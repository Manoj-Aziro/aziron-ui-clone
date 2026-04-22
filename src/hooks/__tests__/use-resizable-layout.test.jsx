import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ResizableLayoutContext, useResizableLayout } from '../use-resizable-layout';

describe('useResizableLayout', () => {
  it('returns default context values when no provider is present', () => {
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

  it('returns provided context value', () => {
    const provided = {
      rightRef: { current: {} },
      leftRef: { current: {} },
      setRightRef: () => {},
      setLeftRef: () => {},
      onToggle: () => {},
      setPreview: () => {},
      closePan: () => {},
      isFullWidth: true,
    };

    const wrapper = ({ children }) => (
      <ResizableLayoutContext.Provider value={provided}>{children}</ResizableLayoutContext.Provider>
    );

    const { result } = renderHook(() => useResizableLayout(), { wrapper });
    expect(result.current).toBe(provided);
  });
});

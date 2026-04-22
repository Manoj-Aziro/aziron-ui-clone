import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePanZoom } from '../usePanZoom';

describe('usePanZoom', () => {
  it('toggles pan mode on double click and updates cursor', () => {
    const { result } = renderHook(() => usePanZoom({ zoom: 1, enabled: true }));
    const container = { style: {}, scrollLeft: 0, scrollTop: 0 };
    result.current.containerRef.current = container;

    expect(result.current.panModeActive).toBe(false);

    const event = { preventDefault: () => {}, stopPropagation: () => {} };
    act(() => {
      result.current.handlers.onDoubleClick(event);
    });

    expect(result.current.panModeActive).toBe(true);
    expect(container.style.cursor).toBe('grab');
  });

  it('handles mouse drag panning only in active pan mode', () => {
    const { result } = renderHook(() => usePanZoom({ zoom: 1, enabled: true }));
    const container = { style: {}, scrollLeft: 100, scrollTop: 200 };
    result.current.containerRef.current = container;

    const mouseEvent = {
      button: 0,
      clientX: 10,
      clientY: 20,
      preventDefault: () => {},
      stopPropagation: () => {},
    };

    act(() => {
      result.current.handlers.onMouseDown(mouseEvent);
    });
    expect(result.current.isPanning).toBe(false);

    act(() => {
      result.current.handlers.onDoubleClick({
        preventDefault: () => {},
        stopPropagation: () => {},
      });
    });

    act(() => {
      result.current.handlers.onMouseDown(mouseEvent);
    });

    expect(result.current.isPanning).toBe(true);

    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 25, clientY: 35 }));
    });

    expect(container.scrollLeft).toBe(85);
    expect(container.scrollTop).toBe(185);

    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handles arrow key scrolling and ignores input targets', () => {
    const { result } = renderHook(() => usePanZoom({ zoom: 1, enabled: true }));
    const container = { style: {}, scrollLeft: 20, scrollTop: 40 };
    result.current.containerRef.current = container;

    const keyEvent = {
      key: 'ArrowDown',
      target: { tagName: 'DIV' },
      preventDefault: () => {},
    };

    act(() => {
      result.current.handlers.onKeyDown(keyEvent);
    });
    expect(container.scrollTop).toBe(90);

    act(() => {
      result.current.handlers.onKeyDown({
        key: 'ArrowLeft',
        target: { tagName: 'INPUT' },
        preventDefault: () => {},
      });
    });

    expect(container.scrollLeft).toBe(20);
  });

  it('handles single touch panning and resets on touch end', () => {
    const { result } = renderHook(() => usePanZoom({ zoom: 1, enabled: true }));
    const container = { style: {}, scrollLeft: 80, scrollTop: 60 };
    result.current.containerRef.current = container;

    act(() => {
      result.current.handlers.onDoubleClick({
        preventDefault: () => {},
        stopPropagation: () => {},
      });
    });

    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 100, clientY: 100 }],
      });
    });

    expect(result.current.isPanning).toBe(true);

    act(() => {
      result.current.handlers.onTouchMove({
        touches: [{ clientX: 90, clientY: 80 }],
      });
    });

    expect(container.scrollLeft).toBe(90);
    expect(container.scrollTop).toBe(80);

    act(() => {
      result.current.handlers.onTouchEnd();
    });
    expect(result.current.isPanning).toBe(false);
  });
});

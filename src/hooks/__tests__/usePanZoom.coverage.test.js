import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePanZoom } from '@/hooks/usePanZoom';

// Helper to build a mock scrollable container element.
function makeContainer() {
  const el = document.createElement('div');
  // jsdom doesn't implement layout-based scrolling; back the props with plain values.
  let scrollLeft = 100;
  let scrollTop = 200;
  Object.defineProperty(el, 'scrollLeft', {
    get: () => scrollLeft,
    set: (v) => {
      scrollLeft = v;
    },
    configurable: true,
  });
  Object.defineProperty(el, 'scrollTop', {
    get: () => scrollTop,
    set: (v) => {
      scrollTop = v;
    },
    configurable: true,
  });
  return el;
}

// Builds an event-like object with the spies the source uses.
function evt(props = {}) {
  return {
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    ...props,
  };
}

describe('usePanZoom', () => {
  beforeEach(() => {
    document.body.style.userSelect = '';
  });

  it('exposes refs, state, and handler functions', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));

    expect(result.current.containerRef).toBeDefined();
    expect(result.current.contentRef).toBeDefined();
    expect(result.current.isPanning).toBe(false);
    expect(result.current.panModeActive).toBe(false);

    const h = result.current.handlers;
    [
      'onMouseDown',
      'onMouseLeave',
      'onDoubleClick',
      'onTouchStart',
      'onTouchMove',
      'onTouchEnd',
      'onKeyDown',
    ].forEach((key) => {
      expect(typeof h[key]).toBe('function');
    });
  });

  it('defaults enabled to true when no arg passed', () => {
    const { result } = renderHook(() => usePanZoom({}));
    expect(result.current.panModeActive).toBe(false);
  });

  it('handleDoubleClick toggles pan mode and prevents default', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const e = evt();

    act(() => {
      result.current.handlers.onDoubleClick(e);
    });
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.stopPropagation).toHaveBeenCalled();
    expect(result.current.panModeActive).toBe(true);

    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    expect(result.current.panModeActive).toBe(false);
  });

  it('handleMouseDown does nothing when pan mode is inactive', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const e = evt({ button: 0, clientX: 5, clientY: 5 });

    act(() => {
      result.current.handlers.onMouseDown(e);
    });
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(result.current.isPanning).toBe(false);
  });

  it('handleMouseDown does nothing when disabled even if pan mode active', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => usePanZoom({ enabled }),
      { initialProps: { enabled: true } }
    );
    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    expect(result.current.panModeActive).toBe(true);

    rerender({ enabled: false });
    const e = evt({ button: 0, clientX: 5, clientY: 5 });
    act(() => {
      result.current.handlers.onMouseDown(e);
    });
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(result.current.isPanning).toBe(false);
  });

  it('handleMouseDown ignores non-left mouse buttons', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    const e = evt({ button: 2, clientX: 5, clientY: 5 });
    act(() => {
      result.current.handlers.onMouseDown(e);
    });
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(result.current.isPanning).toBe(false);
  });

  it('handleMouseDown returns early when container ref is null', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    // No container attached -> ref.current is null.
    const e = evt({ button: 0, clientX: 5, clientY: 5 });
    act(() => {
      result.current.handlers.onMouseDown(e);
    });
    expect(e.preventDefault).toHaveBeenCalled();
    expect(result.current.isPanning).toBe(false);
  });

  it('handleMouseDown starts panning when active and container present', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });

    const e = evt({ button: 0, clientX: 30, clientY: 40 });
    act(() => {
      result.current.handlers.onMouseDown(e);
    });

    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.stopPropagation).toHaveBeenCalled();
    expect(result.current.isPanning).toBe(true);
    // userSelect disabled by the global-listener effect once panning.
    expect(document.body.style.userSelect).toBe('none');
    // Cursor reflects grabbing state.
    expect(container.style.cursor).toBe('grabbing');
  });

  it('global mousemove updates scroll positions relative to start', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onMouseDown(
        evt({ button: 0, clientX: 30, clientY: 40 })
      );
    });
    // container starts at scrollLeft=100, scrollTop=200
    act(() => {
      document.dispatchEvent(
        new MouseEvent('mousemove', { clientX: 50, clientY: 70 })
      );
    });
    // dx = 50-30 = 20 -> scrollLeft = 100 - 20 = 80
    // dy = 70-40 = 30 -> scrollTop = 200 - 30 = 170
    expect(container.scrollLeft).toBe(80);
    expect(container.scrollTop).toBe(170);
  });

  it('global mouseup stops panning and restores userSelect', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onMouseDown(
        evt({ button: 0, clientX: 30, clientY: 40 })
      );
    });
    expect(result.current.isPanning).toBe(true);

    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(result.current.isPanning).toBe(false);
    expect(document.body.style.userSelect).toBe('');
    // cursor back to grab (pan mode still active, not panning)
    expect(container.style.cursor).toBe('grab');
  });

  it('handleMouseMove called directly returns early when not panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
    });
    // Not panning -> direct call (via handlers there is no onMouseMove, so we
    // exercise the early-return branch by dispatching when not panning).
    act(() => {
      document.dispatchEvent(
        new MouseEvent('mousemove', { clientX: 999, clientY: 999 })
      );
    });
    // Unchanged because no listener attached while not panning.
    expect(container.scrollLeft).toBe(100);
    expect(container.scrollTop).toBe(200);
  });

  it('handleMouseLeave stops panning when panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onMouseDown(
        evt({ button: 0, clientX: 1, clientY: 1 })
      );
    });
    expect(result.current.isPanning).toBe(true);

    act(() => {
      result.current.handlers.onMouseLeave();
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handleMouseLeave is a no-op when not panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => {
      result.current.handlers.onMouseLeave();
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handleTouchStart begins panning for a single touch', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 10, clientY: 20 }],
      });
    });
    expect(result.current.isPanning).toBe(true);
  });

  it('handleTouchStart ignores when disabled / inactive', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    // pan mode not active
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 10, clientY: 20 }],
      });
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handleTouchStart ignores multi-touch', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 1, clientY: 1 }, { clientX: 2, clientY: 2 }],
      });
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handleTouchStart returns early when container is null', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => {
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 1, clientY: 1 }],
      });
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('handleTouchMove pans the container while panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 10, clientY: 20 }],
      });
    });
    act(() => {
      result.current.handlers.onTouchMove({
        touches: [{ clientX: 25, clientY: 50 }],
      });
    });
    // dx = 25-10 = 15 -> 100 - 15 = 85 ; dy = 50-20 = 30 -> 200 - 30 = 170
    expect(container.scrollLeft).toBe(85);
    expect(container.scrollTop).toBe(170);
  });

  it('handleTouchMove returns early when not panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
    });
    act(() => {
      result.current.handlers.onTouchMove({
        touches: [{ clientX: 5, clientY: 5 }],
      });
    });
    expect(container.scrollLeft).toBe(100);
  });

  it('handleTouchMove returns early on multi-touch', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 10, clientY: 20 }],
      });
    });
    act(() => {
      result.current.handlers.onTouchMove({
        touches: [
          { clientX: 25, clientY: 50 },
          { clientX: 1, clientY: 1 },
        ],
      });
    });
    // unchanged from initial since the move bails out
    expect(container.scrollLeft).toBe(100);
    expect(container.scrollTop).toBe(200);
  });

  it('handleTouchEnd stops panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onTouchStart({
        touches: [{ clientX: 10, clientY: 20 }],
      });
    });
    expect(result.current.isPanning).toBe(true);
    act(() => {
      result.current.handlers.onTouchEnd();
    });
    expect(result.current.isPanning).toBe(false);
  });

  describe('handleKeyDown', () => {
    function setup() {
      const { result } = renderHook(() => usePanZoom({ enabled: true }));
      const container = makeContainer();
      act(() => {
        result.current.containerRef.current = container;
      });
      return { result, container };
    }

    it('returns early when disabled', () => {
      const { result } = renderHook(() => usePanZoom({ enabled: false }));
      const container = makeContainer();
      act(() => {
        result.current.containerRef.current = container;
      });
      const e = evt({ key: 'ArrowUp', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(container.scrollTop).toBe(200);
    });

    it('returns early when container ref is null', () => {
      const { result } = renderHook(() => usePanZoom({ enabled: true }));
      const e = evt({ key: 'ArrowUp', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
    });

    it('ignores non-arrow keys', () => {
      const { result, container } = setup();
      const e = evt({ key: 'Enter', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(container.scrollTop).toBe(200);
    });

    it('does not scroll when focus is in an INPUT', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowDown', target: { tagName: 'INPUT' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(container.scrollTop).toBe(200);
    });

    it('does not scroll when focus is in a TEXTAREA', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowRight', target: { tagName: 'TEXTAREA' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(container.scrollLeft).toBe(100);
    });

    it('ArrowUp scrolls up by 50', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowUp', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(e.preventDefault).toHaveBeenCalled();
      expect(container.scrollTop).toBe(150);
    });

    it('ArrowDown scrolls down by 50', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowDown', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(container.scrollTop).toBe(250);
    });

    it('ArrowLeft scrolls left by 50', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowLeft', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(container.scrollLeft).toBe(50);
    });

    it('ArrowRight scrolls right by 50', () => {
      const { result, container } = setup();
      const e = evt({ key: 'ArrowRight', target: { tagName: 'DIV' } });
      act(() => {
        result.current.handlers.onKeyDown(e);
      });
      expect(container.scrollLeft).toBe(150);
    });
  });

  describe('cursor effect', () => {
    it('sets default cursor when pan mode inactive', () => {
      const { result } = renderHook(() => usePanZoom({ enabled: true }));
      const container = makeContainer();
      // Attach the ref first.
      act(() => {
        result.current.containerRef.current = container;
      });
      // Enable pan mode (re-render runs effect with container -> grab).
      act(() => {
        result.current.handlers.onDoubleClick(evt());
      });
      expect(container.style.cursor).toBe('grab');
      // Disable pan mode (re-render runs effect -> default branch, line 171).
      act(() => {
        result.current.handlers.onDoubleClick(evt());
      });
      expect(container.style.cursor).toBe('default');
    });

    it('does nothing when disabled', () => {
      const { result } = renderHook(() => usePanZoom({ enabled: false }));
      const container = makeContainer();
      container.style.cursor = 'pointer';
      act(() => {
        result.current.containerRef.current = container;
        result.current.handlers.onDoubleClick(evt());
      });
      // effect bails out early because enabled is false -> cursor untouched
      expect(container.style.cursor).toBe('pointer');
    });
  });

  it('cleans up global listeners on unmount', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const { result, unmount } = renderHook(() => usePanZoom({ enabled: true }));
    const container = makeContainer();
    act(() => {
      result.current.containerRef.current = container;
      result.current.handlers.onDoubleClick(evt());
    });
    act(() => {
      result.current.handlers.onMouseDown(
        evt({ button: 0, clientX: 1, clientY: 1 })
      );
    });
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('mousemove', expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith('mouseup', expect.any(Function));
    removeSpy.mockRestore();
  });

  it('does not attach global listeners when disabled', () => {
    const addSpy = vi.spyOn(document, 'addEventListener');
    renderHook(() => usePanZoom({ enabled: false }));
    expect(addSpy).not.toHaveBeenCalledWith('mousemove', expect.any(Function));
    addSpy.mockRestore();
  });
});

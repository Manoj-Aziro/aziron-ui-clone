import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { usePanZoom } from '@/hooks/usePanZoom';

// Attach a fake scrollable container to the ref so handlers have something to drive.
function attachContainer(result, overrides = {}) {
  const container = {
    scrollLeft: 100,
    scrollTop: 200,
    style: {},
    ...overrides,
  };
  act(() => {
    result.current.containerRef.current = container;
  });
  return container;
}

const evt = (over = {}) => ({
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
  button: 0,
  clientX: 0,
  clientY: 0,
  ...over,
});

describe('usePanZoom', () => {
  beforeEach(() => {
    document.body.style.userSelect = '';
  });

  it('returns the expected shape with refs + handlers', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    expect(result.current.isPanning).toBe(false);
    expect(result.current.panModeActive).toBe(false);
    expect(result.current.containerRef).toBeDefined();
    expect(result.current.contentRef).toBeDefined();
    expect(typeof result.current.handlers.onMouseDown).toBe('function');
    expect(typeof result.current.handlers.onDoubleClick).toBe('function');
    expect(typeof result.current.handlers.onKeyDown).toBe('function');
  });

  it('toggles pan mode on double click', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const e = evt();
    act(() => result.current.handlers.onDoubleClick(e));
    expect(result.current.panModeActive).toBe(true);
    expect(e.preventDefault).toHaveBeenCalled();
    act(() => result.current.handlers.onDoubleClick(evt()));
    expect(result.current.panModeActive).toBe(false);
  });

  it('does not start panning when pan mode is inactive', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    attachContainer(result);
    act(() => result.current.handlers.onMouseDown(evt({ clientX: 10, clientY: 10 })));
    expect(result.current.isPanning).toBe(false);
  });

  it('ignores non-left mouse buttons even when pan mode is active', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    attachContainer(result);
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() => result.current.handlers.onMouseDown(evt({ button: 2 })));
    expect(result.current.isPanning).toBe(false);
  });

  it('starts panning on left mouse down when pan mode is active and moves scroll', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = attachContainer(result, { scrollLeft: 100, scrollTop: 200 });
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() => result.current.handlers.onMouseDown(evt({ clientX: 50, clientY: 60 })));
    expect(result.current.isPanning).toBe(true);

    // simulate a global mousemove (the effect wires it to document)
    act(() => {
      document.dispatchEvent(
        Object.assign(new Event('mousemove'), { clientX: 30, clientY: 40 })
      );
    });
    // dx = 30-50 = -20, dy = 40-60 = -20 -> scrollLeft = 100-(-20)=120
    expect(container.scrollLeft).toBe(120);
    expect(container.scrollTop).toBe(220);

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });
    expect(result.current.isPanning).toBe(false);
  });

  it('does nothing on mouse down without a container', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() => result.current.handlers.onMouseDown(evt()));
    expect(result.current.isPanning).toBe(false);
  });

  it('mouse leave stops panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    attachContainer(result);
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() => result.current.handlers.onMouseDown(evt()));
    expect(result.current.isPanning).toBe(true);
    act(() => result.current.handlers.onMouseLeave());
    expect(result.current.isPanning).toBe(false);
    // calling again is a no-op
    act(() => result.current.handlers.onMouseLeave());
    expect(result.current.isPanning).toBe(false);
  });

  it('supports single-touch panning', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = attachContainer(result, { scrollLeft: 0, scrollTop: 0 });
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() =>
      result.current.handlers.onTouchStart({ touches: [{ clientX: 100, clientY: 100 }] })
    );
    expect(result.current.isPanning).toBe(true);
    act(() =>
      result.current.handlers.onTouchMove({ touches: [{ clientX: 80, clientY: 70 }] })
    );
    expect(container.scrollLeft).toBe(20);
    expect(container.scrollTop).toBe(30);
    act(() => result.current.handlers.onTouchEnd());
    expect(result.current.isPanning).toBe(false);
  });

  it('ignores multi-touch start and move', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    attachContainer(result);
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() =>
      result.current.handlers.onTouchStart({ touches: [{}, {}] })
    );
    expect(result.current.isPanning).toBe(false);
  });

  it('touchStart with no container does not pan', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() =>
      result.current.handlers.onTouchStart({ touches: [{ clientX: 1, clientY: 1 }] })
    );
    expect(result.current.isPanning).toBe(false);
  });

  it('touchStart disabled when pan mode inactive', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    attachContainer(result);
    act(() =>
      result.current.handlers.onTouchStart({ touches: [{ clientX: 1, clientY: 1 }] })
    );
    expect(result.current.isPanning).toBe(false);
  });

  it('keyboard arrow keys scroll the container', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = attachContainer(result, { scrollLeft: 100, scrollTop: 100 });

    const key = (k) => {
      const e = { key: k, preventDefault: vi.fn(), target: { tagName: 'DIV' } };
      act(() => result.current.handlers.onKeyDown(e));
      return e;
    };

    key('ArrowUp');
    expect(container.scrollTop).toBe(50);
    key('ArrowDown');
    expect(container.scrollTop).toBe(100);
    key('ArrowLeft');
    expect(container.scrollLeft).toBe(50);
    key('ArrowRight');
    expect(container.scrollLeft).toBe(100);
  });

  it('keyboard ignores non-arrow keys and input/textarea targets', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    const container = attachContainer(result, { scrollLeft: 100, scrollTop: 100 });

    act(() =>
      result.current.handlers.onKeyDown({
        key: 'Enter',
        preventDefault: vi.fn(),
        target: { tagName: 'DIV' },
      })
    );
    expect(container.scrollTop).toBe(100);

    const e = { key: 'ArrowUp', preventDefault: vi.fn(), target: { tagName: 'INPUT' } };
    act(() => result.current.handlers.onKeyDown(e));
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(container.scrollTop).toBe(100);
  });

  it('keyboard handler no-op without a container', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: true }));
    act(() =>
      result.current.handlers.onKeyDown({
        key: 'ArrowUp',
        preventDefault: vi.fn(),
        target: { tagName: 'DIV' },
      })
    );
    // no throw
    expect(result.current.isPanning).toBe(false);
  });

  it('updates cursor style based on pan mode + panning', () => {
    const { result, rerender } = renderHook(() => usePanZoom({ enabled: true }));
    const container = attachContainer(result, { style: { cursor: '' } });
    // trigger effect by toggling pan mode (which re-renders)
    act(() => result.current.handlers.onDoubleClick(evt()));
    rerender();
    expect(['grab', 'grabbing']).toContain(container.style.cursor);
    act(() => result.current.handlers.onDoubleClick(evt()));
    rerender();
    expect(container.style.cursor).toBe('default');
  });

  it('does nothing when disabled', () => {
    const { result } = renderHook(() => usePanZoom({ enabled: false }));
    attachContainer(result);
    act(() => result.current.handlers.onDoubleClick(evt()));
    act(() => result.current.handlers.onMouseDown(evt()));
    expect(result.current.isPanning).toBe(false);
    act(() =>
      result.current.handlers.onKeyDown({
        key: 'ArrowUp',
        preventDefault: vi.fn(),
        target: { tagName: 'DIV' },
      })
    );
  });
});

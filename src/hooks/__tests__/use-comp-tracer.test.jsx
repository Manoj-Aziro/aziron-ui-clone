import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

const span = vi.hoisted(() => ({
  addEvent: vi.fn(),
  end: vi.fn(),
}));
const startSpan = vi.hoisted(() => vi.fn(() => span));

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer: vi.fn(() => ({ startSpan })),
  },
}));

import useComponentTracer from '../use-comp-tracer';

describe('useComponentTracer', () => {
  beforeEach(() => {
    span.addEvent.mockClear();
    span.end.mockClear();
    startSpan.mockClear();
  });

  it('starts a lifecycle span and records mount on mount', () => {
    renderHook(() => useComponentTracer('MyComp'));
    expect(startSpan).toHaveBeenCalledWith('MyComp.lifecycle');
    expect(span.addEvent).toHaveBeenCalledWith('component.mounted');
    expect(span.end).not.toHaveBeenCalled();
  });

  it('records unmount and ends span on unmount', () => {
    const { unmount } = renderHook(() => useComponentTracer('MyComp'));
    unmount();
    expect(span.addEvent).toHaveBeenCalledWith('component.unmounted');
    expect(span.end).toHaveBeenCalledTimes(1);
  });

  it('restarts the span when componentName changes', () => {
    const { rerender } = renderHook(({ name }) => useComponentTracer(name), {
      initialProps: { name: 'A' },
    });
    expect(startSpan).toHaveBeenCalledWith('A.lifecycle');

    rerender({ name: 'B' });
    // old span ended, new span started
    expect(span.end).toHaveBeenCalled();
    expect(startSpan).toHaveBeenCalledWith('B.lifecycle');
  });
});

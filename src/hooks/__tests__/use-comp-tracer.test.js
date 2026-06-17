import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Shared span/tracer mocks driven by the hook under test.
// Hoisted so they exist before the (also hoisted) vi.mock factory runs and
// before '@opentelemetry/api' is evaluated at the hook's module-init time.
const { mockSpan, startSpan, getTracer } = vi.hoisted(() => {
  const span = {
    addEvent: vi.fn(),
    end: vi.fn(),
  };
  const start = vi.fn(() => span);
  const get = vi.fn(() => ({ startSpan: start }));
  return { mockSpan: span, startSpan: start, getTracer: get };
});

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer,
  },
}));

// Import after the mock is registered.
import useComponentTracer from '../use-comp-tracer.js';

describe('useComponentTracer', () => {
  beforeEach(() => {
    mockSpan.addEvent.mockClear();
    mockSpan.end.mockClear();
    startSpan.mockClear();
    getTracer.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('creates a lifecycle span and records the mount event on mount', () => {
    renderHook(() => useComponentTracer('Widget'));

    // The effect runs on mount: a span named "<component>.lifecycle" is started.
    expect(startSpan).toHaveBeenCalledTimes(1);
    expect(startSpan).toHaveBeenCalledWith('Widget.lifecycle');

    // The mount event is recorded; unmount has not happened yet.
    expect(mockSpan.addEvent).toHaveBeenCalledTimes(1);
    expect(mockSpan.addEvent).toHaveBeenCalledWith('component.mounted');
    expect(mockSpan.end).not.toHaveBeenCalled();
  });

  it('records the unmount event and ends the span on unmount', () => {
    const { unmount } = renderHook(() => useComponentTracer('Panel'));

    expect(mockSpan.addEvent).toHaveBeenCalledWith('component.mounted');

    unmount();

    // Cleanup records the unmount event and ends the span.
    expect(mockSpan.addEvent).toHaveBeenCalledWith('component.unmounted');
    expect(mockSpan.end).toHaveBeenCalledTimes(1);
  });

  it('re-traces when componentName changes (effect dependency)', () => {
    const { rerender } = renderHook(
      ({ name }) => useComponentTracer(name),
      { initialProps: { name: 'First' } },
    );

    expect(startSpan).toHaveBeenCalledWith('First.lifecycle');
    expect(startSpan).toHaveBeenCalledTimes(1);

    // Changing the dependency tears down the old span and starts a new one.
    rerender({ name: 'Second' });

    // Old span unmounted + ended, new span started for the new name.
    expect(mockSpan.addEvent).toHaveBeenCalledWith('component.unmounted');
    expect(mockSpan.end).toHaveBeenCalledTimes(1);
    expect(startSpan).toHaveBeenCalledTimes(2);
    expect(startSpan).toHaveBeenLastCalledWith('Second.lifecycle');
  });

  it('does not re-trace when componentName is unchanged across rerenders', () => {
    const { rerender } = renderHook(
      ({ name }) => useComponentTracer(name),
      { initialProps: { name: 'Stable' } },
    );

    expect(startSpan).toHaveBeenCalledTimes(1);

    rerender({ name: 'Stable' });

    // Same dependency value: effect should not re-run.
    expect(startSpan).toHaveBeenCalledTimes(1);
    expect(mockSpan.end).not.toHaveBeenCalled();
  });
});

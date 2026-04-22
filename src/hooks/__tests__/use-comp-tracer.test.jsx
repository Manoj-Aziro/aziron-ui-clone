import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const tracerMocks = vi.hoisted(() => ({
  span: {
    addEvent: vi.fn(),
    end: vi.fn(),
  },
  startSpan: vi.fn(),
}));

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer: () => ({
      startSpan: tracerMocks.startSpan,
    }),
  },
}));

import useComponentTracer from '../use-comp-tracer';

describe('useComponentTracer', () => {
  it('records mount and unmount lifecycle events on span', () => {
    tracerMocks.startSpan.mockReturnValue(tracerMocks.span);

    const { unmount } = renderHook(() => useComponentTracer('AgentCard'));

    expect(tracerMocks.startSpan).toHaveBeenCalledWith('AgentCard.lifecycle');
    expect(tracerMocks.span.addEvent).toHaveBeenCalledWith('component.mounted');

    unmount();
    expect(tracerMocks.span.addEvent).toHaveBeenCalledWith('component.unmounted');
    expect(tracerMocks.span.end).toHaveBeenCalled();
  });
});

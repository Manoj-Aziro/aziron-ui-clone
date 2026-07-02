import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useViewportGate } from '../useViewportGate';

let observerInstances = [];
const originalIntersectionObserver = window.IntersectionObserver;

class MockIntersectionObserver {
  constructor(callback) {
    this.callback = callback;
    this.observed = new Set();
    observerInstances.push(this);
  }

  disconnect() {
    this.observed.clear();
  }

  observe(element) {
    this.observed.add(element);
  }

  unobserve(element) {
    this.observed.delete(element);
  }
}

afterEach(() => {
  observerInstances = [];
  window.IntersectionObserver = originalIntersectionObserver;
});

describe('useViewportGate', () => {
  it('activates once after the section intersects', async () => {
    window.IntersectionObserver = MockIntersectionObserver;

    const { result } = renderHook(() => useViewportGate());
    const element = document.createElement('section');

    act(() => {
      result.current.ref(element);
    });

    await waitFor(() => {
      expect(observerInstances).toHaveLength(1);
    });
    expect(result.current.isActive).toBe(false);

    act(() => {
      observerInstances[0].callback(
        [{ target: element, isIntersecting: true, intersectionRatio: 1 }],
        observerInstances[0]
      );
    });

    expect(result.current.isActive).toBe(true);
    expect(observerInstances[0].observed.size).toBe(0);
  });

  it('defaults to active when IntersectionObserver is unavailable', () => {
    window.IntersectionObserver = undefined;

    const { result } = renderHook(() => useViewportGate());

    expect(result.current.isActive).toBe(true);
  });
});

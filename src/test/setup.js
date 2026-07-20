import '@testing-library/jest-dom';

import { cleanup } from '@testing-library/react';

import { afterEach, vi } from 'vitest';

// Cleanup after each test

afterEach(() => {
  cleanup();

  vi.clearAllMocks();

  // Reset the controllable IntersectionObserver mock so observers from one test
  // don't leak into the next.
  if (window.global.IntersectionObserver?.clearInstances) {
    window.global.IntersectionObserver.clearInstances();
  }
});

// Mock window.matchMedia

Object.defineProperty(window, 'matchMedia', {
  writable: true,

  value: vi.fn().mockImplementation((query) => ({
    matches: false,

    media: query,

    onchange: null,

    addListener: vi.fn(),

    removeListener: vi.fn(),

    addEventListener: vi.fn(),

    removeEventListener: vi.fn(),

    dispatchEvent: vi.fn(),
  })),
});

// Mock IntersectionObserver
// Tests can call window.IntersectionObserver.triggerAll(true) to fire intersection
// callbacks for every currently-observed element, which is useful for viewport-gated
// components that defer mounting/fetching until they become visible.

window.global.IntersectionObserver = class IntersectionObserver {
  static instances = [];

  static triggerAll(isIntersecting = true) {
    for (const instance of IntersectionObserver.instances) {
      const entries = Array.from(instance.observedElements).map((target) => ({
        target,
        isIntersecting,
        intersectionRatio: isIntersecting ? 1 : 0,
      }));
      instance.callback(entries, instance);
    }
  }

  static clearInstances() {
    IntersectionObserver.instances = [];
  }

  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    this.observedElements = new Set();
    IntersectionObserver.instances.push(this);
  }

  disconnect() {
    this.observedElements.clear();
  }

  observe(element) {
    this.observedElements.add(element);
  }

  unobserve(element) {
    this.observedElements.delete(element);
  }

  takeRecords() {
    return [];
  }
};

// Mock ResizeObserver

window.global.ResizeObserver = class ResizeObserver {
  constructor() {
    this.observedElements = new Set();
  }

  disconnect() {
    this.observedElements.clear();
  }

  observe(element) {
    this.observedElements.add(element);
  }

  unobserve(element) {
    this.observedElements.delete(element);
  }
};

// Mock FileReader

window.global.FileReader = class FileReader {
  readAsDataURL = vi.fn();

  onload = null;

  onerror = null;

  result = null;
};

// Mock DOMMatrix (required by pdf.js / react-pdf at module evaluation time;
// jsdom does not implement it). Minimal stub: enough to let pdf.js construct
// `new DOMMatrix()` during module init without throwing in the jsdom env.

if (globalThis.DOMMatrix === undefined) {
  globalThis.DOMMatrix = class DOMMatrix {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
    e = 0;
    f = 0;
    m11 = 1;
    m12 = 0;
    m13 = 0;
    m14 = 0;
    m21 = 0;
    m22 = 1;
    m23 = 0;
    m24 = 0;
    m31 = 0;
    m32 = 0;
    m33 = 1;
    m34 = 0;
    m41 = 0;
    m42 = 0;
    m43 = 0;
    m44 = 1;

    constructor(init) {
      this._init = init;
    }

    multiply() {
      return this;
    }

    translate() {
      return this;
    }

    scale() {
      return this;
    }

    inverse() {
      return this;
    }
  };
}

// Mock crypto.randomUUID

if (window.crypto === undefined) {
  window.crypto = {
    randomUUID: () => Math.random().toString(36).substring(2, 15),
  };
} else if (!window.crypto.randomUUID) {
  window.crypto.randomUUID = () => Math.random().toString(36).substring(2, 15);
}

// Mock localStorage

const localStorageStore = new Map();

const localStorageMock = {
  getItem: vi.fn((key) => localStorageStore.get(key) ?? null),
  setItem: vi.fn((key, value) => localStorageStore.set(key, value)),
  removeItem: vi.fn((key) => localStorageStore.delete(key)),
  clear: vi.fn(() => localStorageStore.clear()),
};

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

// jsdom has no layout engine, so Range/Element layout-measurement APIs that editors
// like CodeMirror call during their measure pass (getClientRects / getBoundingClientRect)
// are missing and surface as unhandled "textRange(...).getClientRects is not a function"
// errors that fail the run even when the test itself passes. Provide inert stubs.

const emptyRect = () => ({
  top: 0,
  left: 0,
  bottom: 0,
  right: 0,
  width: 0,
  height: 0,
  x: 0,
  y: 0,
  toJSON: () => ({}),
});

if (globalThis.Range !== undefined) {
  globalThis.Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    *[Symbol.iterator]() {},
  });
  globalThis.Range.prototype.getBoundingClientRect = emptyRect;
}

if (typeof document !== 'undefined' && typeof document.createRange === 'function') {
  const originalCreateRange = document.createRange.bind(document);
  document.createRange = () => {
    const range = originalCreateRange();
    range.getClientRects = () => ({
      length: 0,
      item: () => null,
      *[Symbol.iterator]() {},
    });
    range.getBoundingClientRect = emptyRect;
    return range;
  };
}

// Suppress console errors in tests (optional)

window.console = {
  ...console,

  error: vi.fn(),

  warn: vi.fn(),
};

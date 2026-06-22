import '@testing-library/jest-dom';

import { cleanup } from '@testing-library/react';

import { afterEach, vi } from 'vitest';

// Cleanup after each test

afterEach(() => {
  cleanup();

  vi.clearAllMocks();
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

window.global.IntersectionObserver = class IntersectionObserver {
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
  constructor() {
    this.readAsDataURL = vi.fn();

    this.onload = null;

    this.onerror = null;

    this.result = null;
  }
};

// Mock DOMMatrix (required by pdf.js / react-pdf at module evaluation time;
// jsdom does not implement it). Minimal stub: enough to let pdf.js construct
// `new DOMMatrix()` during module init without throwing in the jsdom env.

if (typeof globalThis.DOMMatrix === 'undefined') {
  globalThis.DOMMatrix = class DOMMatrix {
    constructor(init) {
      this.a = 1;
      this.b = 0;
      this.c = 0;
      this.d = 1;
      this.e = 0;
      this.f = 0;
      this.m11 = 1;
      this.m12 = 0;
      this.m13 = 0;
      this.m14 = 0;
      this.m21 = 0;
      this.m22 = 1;
      this.m23 = 0;
      this.m24 = 0;
      this.m31 = 0;
      this.m32 = 0;
      this.m33 = 1;
      this.m34 = 0;
      this.m41 = 0;
      this.m42 = 0;
      this.m43 = 0;
      this.m44 = 1;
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

if (typeof window.crypto === 'undefined') {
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

if (typeof globalThis.Range !== 'undefined') {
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

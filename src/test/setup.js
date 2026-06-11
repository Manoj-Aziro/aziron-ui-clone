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

// Suppress console errors in tests (optional)

window.console = {
  ...console,

  error: vi.fn(),

  warn: vi.fn(),
};

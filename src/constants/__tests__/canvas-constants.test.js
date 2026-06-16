import { describe, expect, it } from 'vitest';

import {
  CANVAS_APP_NAME,
  CANVAS_ROUTE_BASE,
  CANVAS_API_BASE,
  GENERATION_STATUS,
  CANVAS_MODELS,
  DEFAULT_MODEL,
  HOST_STATUS,
  PREVIEW_MODE,
  STUDIO_LAYOUT,
  studioLayoutStorageKey,
  DEVICE_SIZE,
  DEVICE_DIMENSIONS,
} from '../canvas-constants';

describe('canvas-constants', () => {
  it('exposes naming/identifier touchpoints', () => {
    expect(CANVAS_APP_NAME).toBe('Aziron Canvas');
    expect(CANVAS_ROUTE_BASE).toBe('/canvas');
    expect(CANVAS_API_BASE).toBe('/api/v1/pulse/canvas');
  });

  it('exposes generation status enum', () => {
    expect(GENERATION_STATUS).toEqual({
      IDLE: 'idle',
      GENERATING: 'generating',
      READY: 'ready',
      ERROR: 'error',
    });
  });

  it('exposes selectable models with default', () => {
    expect(Array.isArray(CANVAS_MODELS)).toBe(true);
    expect(CANVAS_MODELS).toHaveLength(2);
    const keys = CANVAS_MODELS.map((m) => m.key);
    expect(keys).toContain('sonnet');
    expect(keys).toContain('opus');
    CANVAS_MODELS.forEach((model) => {
      expect(model).toHaveProperty('key');
      expect(model).toHaveProperty('label');
      expect(model).toHaveProperty('hint');
    });
    expect(DEFAULT_MODEL).toBe('sonnet');
    expect(keys).toContain(DEFAULT_MODEL);
  });

  it('exposes host status enum', () => {
    expect(HOST_STATUS).toEqual({
      NONE: 'none',
      PROVISIONING: 'provisioning',
      BUILDING: 'building',
      LIVE: 'live',
      ERROR: 'host_error',
    });
  });

  it('exposes preview and studio layout modes', () => {
    expect(PREVIEW_MODE).toEqual({ PREVIEW: 'preview', CODE: 'code' });
    expect(STUDIO_LAYOUT).toEqual({ CHAT: 'chat', SPLIT: 'split', PREVIEW: 'preview' });
  });

  it.each([
    ['proj-1', 'canvas-studio:layout:proj-1'],
    ['', 'canvas-studio:layout:'],
    [42, 'canvas-studio:layout:42'],
    [undefined, 'canvas-studio:layout:undefined'],
    [null, 'canvas-studio:layout:null'],
  ])('studioLayoutStorageKey(%p) => %p', (input, expected) => {
    expect(studioLayoutStorageKey(input)).toBe(expected);
  });

  it('exposes device sizes and dimensions', () => {
    expect(DEVICE_SIZE).toEqual({ DESKTOP: 'desktop', TABLET: 'tablet', MOBILE: 'mobile' });
    Object.values(DEVICE_SIZE).forEach((size) => {
      expect(DEVICE_DIMENSIONS[size]).toBeDefined();
      expect(DEVICE_DIMENSIONS[size]).toHaveProperty('width');
      expect(DEVICE_DIMENSIONS[size]).toHaveProperty('height');
      expect(DEVICE_DIMENSIONS[size]).toHaveProperty('label');
    });
    expect(DEVICE_DIMENSIONS.desktop.width).toBe('100%');
    expect(DEVICE_DIMENSIONS.tablet.width).toBe(834);
    expect(DEVICE_DIMENSIONS.mobile.width).toBe(390);
  });
});

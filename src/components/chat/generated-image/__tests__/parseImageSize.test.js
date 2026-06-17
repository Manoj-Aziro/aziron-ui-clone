import { describe, expect, it } from 'vitest';

import { parseImageSize, DEFAULT_GENERATED_IMAGE_SIZE } from '../parseImageSize';

describe('parseImageSize', () => {
  it('exposes a default size constant', () => {
    expect(DEFAULT_GENERATED_IMAGE_SIZE).toBe('1024x1024');
  });

  it('parses a valid size string', () => {
    const r = parseImageSize('800x600');
    expect(r.width).toBe(800);
    expect(r.height).toBe(600);
    expect(r.aspectRatio).toBe('800 / 600');
    expect(r.displayWidth).toBeLessThanOrEqual(384);
  });

  it('handles the unicode × separator', () => {
    const r = parseImageSize('512×256');
    expect(r.width).toBe(512);
    expect(r.height).toBe(256);
  });

  it('does not scale up small images', () => {
    const r = parseImageSize('100x100');
    expect(r.displayWidth).toBe(100);
    expect(r.displayHeight).toBe(100);
  });

  it('scales down large images preserving aspect ratio', () => {
    const r = parseImageSize('1024x512');
    expect(r.displayWidth).toBe(384);
    expect(r.displayHeight).toBe(192);
  });

  it('falls back to default for empty/invalid input', () => {
    const r = parseImageSize('');
    expect(r.width).toBe(1024);
    expect(r.height).toBe(1024);

    const bad = parseImageSize('not-a-size');
    expect(bad.width).toBe(1024);
    expect(bad.height).toBe(1024);
  });

  it('falls back to default for non-string input', () => {
    const r = parseImageSize(undefined);
    expect(r.width).toBe(1024);
  });
});

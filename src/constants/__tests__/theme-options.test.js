import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Moon: function Moon() {
    return null;
  },
  Sun: function Sun() {
    return null;
  },
}));

import {
  DEFAULT_COLOR_ID,
  DEFAULT_MODE_ID,
  THEME_COLORS,
  LANGUAGES,
  THEME_COLOR_MAP,
  THEME_VARIANTS,
  getThemeForSelection,
} from '../theme-options';

describe('theme-options', () => {
  it('exposes default ids', () => {
    expect(DEFAULT_COLOR_ID).toBe('default');
    expect(DEFAULT_MODE_ID).toBe('light');
  });

  it('THEME_COLORS each have light + dark modes', () => {
    expect(THEME_COLORS.length).toBeGreaterThan(0);
    THEME_COLORS.forEach((color) => {
      expect(color).toHaveProperty('id');
      expect(color).toHaveProperty('name');
      expect(color).toHaveProperty('swatch');
      expect(color.modes).toHaveProperty('light');
      expect(color.modes).toHaveProperty('dark');
    });
  });

  it('LANGUAGES lists supported locales', () => {
    const codes = LANGUAGES.map((l) => l.code);
    expect(codes).toContain('en');
    expect(codes).toContain('ja');
    LANGUAGES.forEach((lang) => {
      expect(lang).toHaveProperty('name');
      expect(lang).toHaveProperty('nativeName');
      expect(lang).toHaveProperty('flag');
    });
  });

  it('THEME_COLOR_MAP indexes colors by id', () => {
    THEME_COLORS.forEach((color) => {
      expect(THEME_COLOR_MAP[color.id]).toEqual(color);
    });
    expect(Object.keys(THEME_COLOR_MAP)).toHaveLength(THEME_COLORS.length);
  });

  it('THEME_VARIANTS flattens every color/mode pair', () => {
    expect(THEME_VARIANTS).toHaveLength(THEME_COLORS.length * 2);
    THEME_VARIANTS.forEach((variant) => {
      expect(variant).toHaveProperty('theme');
      expect(variant).toHaveProperty('colorId');
      expect(variant).toHaveProperty('mode');
      expect(variant).toHaveProperty('icon');
      expect(variant).toHaveProperty('label');
    });
  });

  it('THEME_VARIANTS labels default color as Light/Dark and others suffixed', () => {
    const defaultLight = THEME_VARIANTS.find(
      (v) => v.colorId === DEFAULT_COLOR_ID && v.mode === 'light'
    );
    const defaultDark = THEME_VARIANTS.find(
      (v) => v.colorId === DEFAULT_COLOR_ID && v.mode === 'dark'
    );
    expect(defaultLight.label).toBe('Light');
    expect(defaultDark.label).toBe('Dark');

    const nonDefaultDark = THEME_VARIANTS.find(
      (v) => v.colorId !== DEFAULT_COLOR_ID && v.mode === 'dark'
    );
    const nonDefaultLight = THEME_VARIANTS.find(
      (v) => v.colorId !== DEFAULT_COLOR_ID && v.mode === 'light'
    );
    expect(nonDefaultDark.label).toMatch(/ Dark$/);
    expect(nonDefaultLight.label).not.toMatch(/ Dark$/);
  });

  describe('getThemeForSelection', () => {
    it('returns the mapped theme for known color + mode', () => {
      expect(getThemeForSelection('default', 'light')).toBe('light');
      expect(getThemeForSelection('default', 'dark')).toBe('dark');
      expect(getThemeForSelection('graphite', 'dark')).toBe('graphite-dark');
    });

    it('falls back to default color for unknown colorId', () => {
      expect(getThemeForSelection('does-not-exist', 'light')).toBe(
        THEME_COLOR_MAP[DEFAULT_COLOR_ID].modes.light
      );
    });

    it('falls back to default mode for unknown modeId', () => {
      expect(getThemeForSelection('graphite', 'unknown-mode')).toBe(
        THEME_COLOR_MAP.graphite.modes[DEFAULT_MODE_ID]
      );
    });

    it.each([
      [undefined, undefined],
      [null, null],
      ['', ''],
    ])('handles nullish/empty inputs (%p, %p)', (colorId, modeId) => {
      const result = getThemeForSelection(colorId, modeId);
      expect(result).toBe(THEME_COLOR_MAP[DEFAULT_COLOR_ID].modes[DEFAULT_MODE_ID]);
    });
  });
});

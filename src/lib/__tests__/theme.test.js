import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { applyThemePreference } from '../theme';

describe('applyThemePreference', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.style.colorScheme = '';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does nothing when themeName is falsy', () => {
    const setTheme = vi.fn();
    applyThemePreference('', setTheme);
    applyThemePreference(null, setTheme);
    applyThemePreference(undefined, setTheme);
    expect(setTheme).not.toHaveBeenCalled();
  });

  it('does nothing when setTheme is not a function', () => {
    expect(() => applyThemePreference('dark', null)).not.toThrow();
    expect(() => applyThemePreference('dark', 'not-a-fn')).not.toThrow();
  });

  it('calls setTheme and sets colorScheme dark for a dark theme', () => {
    const setTheme = vi.fn();
    applyThemePreference('aziron-dark', setTheme);
    expect(setTheme).toHaveBeenCalledWith('aziron-dark');
    vi.runAllTimers();
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('sets colorScheme light for a non-dark theme', () => {
    const setTheme = vi.fn();
    applyThemePreference('light', setTheme);
    expect(setTheme).toHaveBeenCalledWith('light');
    vi.runAllTimers();
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('treats a theme name containing "dark" as dark', () => {
    const setTheme = vi.fn();
    applyThemePreference('high-contrast-dark', setTheme);
    vi.runAllTimers();
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });
});

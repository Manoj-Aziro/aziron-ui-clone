import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * featureFlags.js reads `import.meta.env.VITE_ENABLE_NOTIFICATION_SYSTEM` at
 * module-evaluation time and resolves it through an internal `parseBooleanEnv`
 * helper. To exercise every branch of that helper we stub the env var, reset the
 * module registry, then dynamically re-import so the top-level constant is
 * recomputed against the stubbed value.
 */
async function importWithEnv(value) {
  vi.resetModules();
  if (value === undefined) {
    // Explicitly clear so import.meta.env.VITE_ENABLE_NOTIFICATION_SYSTEM is undefined
    vi.stubEnv('VITE_ENABLE_NOTIFICATION_SYSTEM', undefined);
  } else {
    vi.stubEnv('VITE_ENABLE_NOTIFICATION_SYSTEM', value);
  }
  return import('../featureFlags');
}

describe('featureFlags', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('defaults notifications to disabled when the env var is undefined', async () => {
    const mod = await importWithEnv(undefined);
    expect(mod.isNotificationSystemEnabled).toBe(false);
  });

  it.each([
    ['true', true],
    ['TRUE', true],
    ['True', true],
    ['false', false],
    ['FALSE', false],
    ['0', false],
    ['1', false],
    ['yes', false],
    ['', false],
    ['anything-else', false],
  ])('parses VITE_ENABLE_NOTIFICATION_SYSTEM=%j as %s', async (raw, expected) => {
    const mod = await importWithEnv(raw);
    expect(mod.isNotificationSystemEnabled).toBe(expected);
  });

  it('exposes the flag as a boolean primitive', async () => {
    const mod = await importWithEnv('true');
    expect(typeof mod.isNotificationSystemEnabled).toBe('boolean');
  });

  it('defaults dashboard tool selector to disabled when the env var is undefined', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_DASHBOARD_TOOL_SELECTOR', undefined);
    const mod = await import('../featureFlags');
    expect(mod.isDashboardToolSelectorEnabled).toBe(false);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('parses VITE_ENABLE_DASHBOARD_TOOL_SELECTOR=%j as %s', async (raw, expected) => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_DASHBOARD_TOOL_SELECTOR', raw);
    const mod = await import('../featureFlags');
    expect(mod.isDashboardToolSelectorEnabled).toBe(expected);
  });
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    // Undo vi.stubGlobal/stubEnv after every test so a stubbed global (timers,
    // EventSource, fetch, etc.) from one suite can't leak into another — the
    // pre-existing cause of order-dependent flakiness under parallel load.
    // NOTE: clearMocks/restoreMocks are intentionally NOT enabled: several
    // tests assert on mock calls made at module-import time (e.g. i18n config),
    // and resetting call history before each test would wipe those.
    unstubGlobals: true,
    unstubEnvs: true,
    // Heavy RTL integration tests (many user-event interactions) can exceed the
    // 5s default under parallel CPU load, causing intermittent timeouts. 15s
    // gives them headroom without masking genuine hangs.
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov', 'json-summary'],
      reportOnFailure: true,
      exclude: [
        'node_modules/',
        'src/test/',
        'src/main.jsx',
        'src/polyfills.js',
        '**/*.test.{js,jsx,ts,tsx}',
        '**/__tests__/**',
        '**/dist/**',
        '**/build/**',
        '**/.{idea,git,cache,output,temp}/**',
        '**/{karma,rollup,webpack,vite,vitest,tsup,build}.config.*',
        'src/data/*',
      ],
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      all: true,
      lines: 80,
      functions: 80,
      branches: 80,
      statements: 80,
    },
    // Only unit tests under src/. The Playwright e2e suite lives in e2e/ (and
    // helpers in tests/) and is run by `playwright test`, not vitest — without
    // these excludes vitest would pick up e2e/*.spec.js and fail (no browser).
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    exclude: ['node_modules', 'dist', 'build', '.git', 'e2e/**', 'tests/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});

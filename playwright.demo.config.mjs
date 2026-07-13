import { devices } from '@playwright/test';
export default {
  testDir: './e2e',
  testMatch: 'canvas-demo.spec.js',
  timeout: 130000,
  fullyParallel: false,
  retries: 0,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:3000',
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 900 },
    video: { mode: 'on', size: { width: 1366, height: 900 } },
    trace: 'off',
  },
};

#!/usr/bin/env node
import { spawnSync } from 'child_process';
import process from 'node:process';

// Step 1: Clear previous coverage artifacts before running tests.
spawnSync('node', ['scripts/coverage-clean.js'], { stdio: 'inherit', shell: true });

// Step 2: Run Playwright E2E tests with coverage collection enabled.
const testResult = spawnSync('npx', ['playwright', 'test'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, VITE_E2E_COVERAGE: 'true' },
});

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

// Step 4: Generate the final coverage report from collected data.
spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true });

// Step 5: Exit with the Playwright test status code (default to 1 if unavailable).
process.exit(testResult.status ?? 1);

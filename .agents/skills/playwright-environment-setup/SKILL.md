---
name: playwright-environment-setup
description: Use when a machine needs Playwright and browsers installed before running e2e tests
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
---

# Playwright Environment Setup

## Overview

Installs `@playwright/test` as a dev dependency, downloads the Chromium/Firefox/WebKit browser binaries plus their OS-level shared library dependencies, and generates a starter config so Playwright e2e tests can run on this machine or CI runner.

## When to Use

- A fresh machine or CI runner needs to execute Playwright e2e tests for the first time.
- `npx playwright test` fails with a browser-not-found error (`Executable doesn't exist at ...`) or a missing shared library error (e.g. `libnspr4.so`).
- The project's `@playwright/test` version was bumped and the locally cached browser binaries are now out of sync with it.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "node",
      "label": "Node.js installed",
      "check": {"kind": "binary", "value": "node"},
      "severity": "block",
      "install": "https://nodejs.org/en/download",
      "docs": "https://nodejs.org/en/docs",
      "setup": [
        {"id": "install-node", "label": "Install Node.js LTS (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "node"]}
      ]
    },
    {
      "id": "playwright-cli",
      "label": "Playwright CLI resolves in the project",
      "check": {"kind": "command", "argv": ["npx", "playwright", "--version"]},
      "severity": "warn",
      "docs": "https://playwright.dev/docs/intro",
      "setup": [
        {"id": "install-playwright", "label": "Install @playwright/test as a dev dependency", "kind": "command", "argv": ["npm", "install", "-D", "@playwright/test"]}
      ]
    }
  ]
}
```

The `node` check blocks (nothing here runs without Node); the `playwright-cli` check only warns, since installing `@playwright/test` is itself the first workflow step below.

## Workflow

1. Verify Node.js: `node --version` — Playwright supports current Node LTS releases. Install via the OS package manager or nvm if missing.
2. Add Playwright's test runner as a dev dependency: `npm install -D @playwright/test`.
3. Install the browser binaries and their OS-level dependencies together: `npx playwright install --with-deps`. This downloads Chromium, Firefox, and WebKit into Playwright's local cache (`~/.cache/ms-playwright` on Linux/macOS) and, on Linux, apt-installs the shared libraries (e.g. `libnspr4`, `libnss3`, `libasound2`) those browsers need — this step commonly needs `sudo` on a bare Linux runner.
4. Verify the install: `npx playwright --version` should print a version, and `npx playwright test --list` (run from a project with tests) should enumerate tests without a browser-launch error.
5. If the project has no Playwright config yet, generate a starter one: `npx playwright init`. This scaffolds `playwright.config.ts`, an example test, and a `tests/` (or chosen) directory with sensible defaults (base URL, projects for each browser, retries in CI).

## Common Mistakes

- Running `npx playwright install` (browsers only) on a fresh Linux CI image without `--with-deps` — the binaries download fine but tests fail at launch with missing shared library errors.
- Bumping the `@playwright/test` version in `package.json` without re-running `npx playwright install` — the cached browser binaries are then a different version than the test runner expects, causing protocol mismatch errors.
- Hand-rolling a `playwright.config.ts` instead of running `npx playwright init` first, then omitting fields (`baseURL`, per-browser `projects`, CI-only `retries`) that cause tests to behave differently locally vs. in CI.

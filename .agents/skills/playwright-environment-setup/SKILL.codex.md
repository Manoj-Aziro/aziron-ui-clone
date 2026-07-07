---
name: playwright-environment-setup
description: Use when a machine needs Playwright and browsers installed before running e2e tests
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: codex
---

# Playwright Environment Setup (Codex CLI)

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

## Workflow

Run commands through Codex's shell exec tool. `npx playwright install --with-deps` shells out to the system package manager to install OS shared libraries and commonly needs `sudo` and network access the sandbox may not grant — if it fails for that reason, escalate to the user to run it outside the sandbox rather than retrying with elevated flags.

1. Verify Node.js: `node --version`. If missing, tell the user the exact install command for their platform and wait for confirmation rather than installing a runtime yourself.
2. Add Playwright's test runner: `npm install -D @playwright/test`.
3. Install browsers and OS dependencies together: `npx playwright install --with-deps`. If the sandbox blocks the package-manager step or the browser download (no network egress), tell the user to run this exact command outside the sandbox, then continue once they confirm it succeeded.
4. Verify: `npx playwright --version`, then `npx playwright test --list` if tests already exist, to confirm no browser-launch error.
5. If no config exists, run `npx playwright init` and read back the generated `playwright.config.ts` before assuming its defaults (test directory, base URL) match the project.

## Common Mistakes

- Attempting to bypass a sandbox permission failure on `npx playwright install --with-deps` by adding `sudo` or disabling sandboxing instead of asking the user to run it outside the sandbox.
- Assuming plain `npx playwright install` (no `--with-deps`) is enough on a Linux CI image — missing shared libraries surface later as opaque browser-launch failures.
- Overwriting an existing, customized `playwright.config.ts` by re-running `npx playwright init` without checking for one first.

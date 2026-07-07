---
name: playwright-environment-setup
description: Use when a machine needs Playwright and browsers installed before running e2e tests
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: copilot
---

# Playwright Environment Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal (Copilot's "Run in Terminal" tool), confirming each command with the user before execution.

1. Verify Node.js: `node --version`. If missing, ask the user to install it via their preferred method (nvm, fnm, or the OS package manager) rather than choosing one for them.
2. Add Playwright's test runner: `npm install -D @playwright/test`.
3. Install browsers and OS dependencies together: `npx playwright install --with-deps`. On Linux this needs `sudo` to apt-install shared libraries — if it fails with a permission error, ask the user to re-run it in a terminal with the needed privileges rather than escalating automatically.
4. Verify: `npx playwright --version`, then `npx playwright test --list` if tests already exist, to confirm no browser-launch error.
5. If no config exists, run `npx playwright init` and walk the user through the generated `playwright.config.ts` before relying on its defaults (test directory, base URL) matching the actual project layout.

## Common Mistakes

- Re-running a failed `npx playwright install --with-deps` with `sudo` automatically instead of asking the user to grant the needed privileges themselves.
- Assuming plain `npx playwright install` (no `--with-deps`) is enough on a Linux CI image — missing shared libraries surface later as opaque browser-launch failures.
- Silently overwriting an existing, customized `playwright.config.ts` by re-running `npx playwright init` without checking for one first.

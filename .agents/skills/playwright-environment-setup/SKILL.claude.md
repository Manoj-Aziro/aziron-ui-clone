---
name: playwright-environment-setup
description: Use when a machine needs Playwright and browsers installed before running e2e tests
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: claude
---

# Playwright Environment Setup (Claude Code)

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

Use the Bash tool for every step below.

1. Verify Node.js: `node --version`. If missing, stop and tell the user to install it (Node install often involves a version manager choice — `nvm`, `fnm`, the system package manager — that you shouldn't pick silently).
2. Add Playwright's test runner: `npm install -D @playwright/test`.
3. Install browsers and OS dependencies together: `npx playwright install --with-deps`. On Linux this shells out to the system package manager (`apt-get` under the hood) and commonly needs `sudo` — if the command fails with a permission error, **stop and ask the user** to run it themselves in a privileged terminal rather than retrying with an escalated command yourself.
4. Verify: `npx playwright --version`, then `npx playwright test --list` if the project already has tests, to confirm no browser-launch error.
5. If no config exists, run `npx playwright init` and review the generated `playwright.config.ts` with the user before treating it as final — it makes assumptions (test directory, base URL) that may not match the project's actual app layout.

## Common Mistakes

- Retrying `npx playwright install --with-deps` with `sudo` prepended automatically after a permission failure instead of asking the user — silently elevating privileges on their machine is not appropriate for an automated tool.
- Assuming `npx playwright install` (no `--with-deps`) is sufficient on Linux CI images — it isn't; missing shared libraries surface as opaque browser-launch crashes later.
- Overwriting an existing `playwright.config.ts` by re-running `npx playwright init` without checking whether one is already present and customized.

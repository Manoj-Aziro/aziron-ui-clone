---
name: playwright-environment-setup
description: Use when a machine needs Playwright and browsers installed before running e2e tests
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: aziron
---

# Playwright Environment Setup (Aziron)

## Overview

Installs `@playwright/test` as a dev dependency, downloads the Chromium/Firefox/WebKit browser binaries plus their OS-level shared library dependencies, and generates a starter config so Playwright e2e tests can run on this machine or CI runner. `aziron skill install playwright-environment-setup` already ran the `binary:node` precheck below before this skill was deployed — this document is what to do next.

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

The `node` prerequisite blocks install; `playwright-cli` only warns and offers the `npm install -D @playwright/test` setup step interactively through `aziron skill install`'s prompt flow, since installing it is itself the first workflow step.

## Workflow

1. If the `playwright-cli` warning fired during install, run the offered setup step (`npm install -D @playwright/test`) or confirm it's already a `package.json` dev dependency.
2. Install the browser binaries and their OS-level dependencies together: `npx playwright install --with-deps`. On a bare Linux runner this apt-installs shared libraries (`libnspr4`, `libnss3`, `libasound2`, etc.) alongside the browser downloads and commonly needs `sudo` — for CI runners installing this skill non-interactively, bake this step into the runner image or grant the install user passwordless `sudo` for `apt-get` rather than prompting mid-pipeline.
3. Verify: `npx playwright --version` prints a version, and `npx playwright test --list` enumerates tests without a browser-launch error.
4. If no config exists yet, generate one: `npx playwright init` — scaffolds `playwright.config.ts`, an example test, and a base test directory.
5. Hand off to the specific Playwright-facing skill/kit member you actually need (`playwright-test-authoring`, `playwright-coverage-gap-analysis-plan`) — this skill only establishes the base runnable environment.

## Common Mistakes

- Treating the `warn`-severity `playwright-cli` check as "done" — a warning means the skill installed, not that browsers are downloaded yet.
- Running `npx playwright install` without `--with-deps` on a fresh Linux image — binaries download fine but tests fail at launch with missing shared library errors.
- Bumping `@playwright/test` in `package.json` without re-running `npx playwright install`, leaving cached browsers at a mismatched version.

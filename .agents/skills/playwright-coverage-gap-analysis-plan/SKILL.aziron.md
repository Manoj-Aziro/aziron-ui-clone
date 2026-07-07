---
name: playwright-coverage-gap-analysis-plan
description: Use when a PR adds UI code and existing Playwright coverage on that new code is unknown, before deciding what tests to write next
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: aziron
---

# Playwright Coverage Gap Analysis & Plan (Aziron)

## Overview

Runs the existing Playwright suite with V8/Istanbul coverage instrumentation, diffs the current branch against its PR base to isolate newly added/changed JS/TS lines, and produces a written gap-coverage plan mapping uncovered lines/functions to concrete test cases. This skill only produces a plan — it does not write or fix tests. Pair with `playwright-fix-coverage-and-broken-tests` to execute the plan. `aziron skill install playwright-coverage-gap-analysis-plan` already verified the prerequisites below before this skill was deployed. This is the JS/Playwright analog of `pytest-coverage-gap-analysis-plan`, ported from coverage.py's JSON report to Istanbul/nyc's `coverage-final.json` format.

## When to Use

- A PR adds UI code and reviewers want a concrete list of what's untested before approving.
- CI coverage dropped and someone needs specifics, not just a percentage.
- Before starting `playwright-fix-coverage-and-broken-tests`, to have a plan to execute against.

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
      "docs": "https://nodejs.org/en/docs"
    },
    {
      "id": "git",
      "label": "git installed (for diffing the PR against its base branch)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block"
    }
  ]
}
```

Both prerequisites block — there is nothing this skill can do without Node to run the script and git to compute the diff. It assumes `@playwright/test` and `c8` are already available in the project; run `playwright-environment-setup` first if they aren't.

## Workflow

1. Identify the PR's base ref: `git merge-base HEAD origin/main` (substitute the actual base branch if not `main`).
2. Run the suite with coverage instrumentation: `npx c8 --reporter=json npx playwright test`. This wraps Playwright with Node's built-in V8 coverage and writes `coverage/coverage-final.json` in Istanbul format — no extra babel/ts instrumentation step needed.
3. Run the shared script to compute the actual gap and emit the plan: `node scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json > coverage-gap-plan.md`. It diffs the PR against `<base_ref>`, intersects the changed lines with `coverage-final.json`'s per-statement hit counts, and attributes each gap to its enclosing function via `fnMap` — pre-existing untested code the PR didn't touch is automatically excluded. See `scripts/diff-coverage-gaps.js` for the full logic.
4. Review the generated `coverage-gap-plan.md`; add a one-line note to any item that needs more context before handing off to `playwright-fix-coverage-and-broken-tests`.

## Common Mistakes

- Passing the wrong `<base_ref>` (e.g. `HEAD` instead of the PR's actual base) — the script will report zero or the wrong gaps.
- Running `playwright test` without the `c8` wrapper — there is then no `coverage-final.json` at all, and the script has nothing to read.
- Treating the whole-repo coverage % from `c8`'s text summary as the deliverable — the actionable output is `coverage-gap-plan.md`.
- Starting to fix tests while still running this skill — that's `playwright-fix-coverage-and-broken-tests`'s job.

---
name: bug-regression-root-cause-tracing
description: Use when a regression appeared and the introducing change needs to be found
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: codex
---

# Bug Regression Root Cause Tracing (Codex CLI)

## Overview

Uses `git bisect` against a reliable repro to pin down exactly which commit introduced a regression, then confirms the culprit before handing it off — as the proximate trigger, not the finished root cause — to a full RCA if the regression reached production.

## When to Use

- Something that used to work is now broken and the introducing commit isn't obvious from recent history alone.
- A regression is reported against "some version between vX and vY" and the exact culprit needs to be pinned down before it can be fixed or reverted.
- A production incident's RCA needs the specific introducing commit identified as its proximate trigger.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (git bisect is the mechanism this skill relies on)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/docs/git-bisect"
    }
  ]
}
```

## Workflow

Use `apply_patch` to write the repro file, then run every `git bisect` step through Codex's sandboxed shell exec. Bisecting and running a local repro/test suite is a purely local, reversible operation and works fine inside the sandbox; only escalate if the repro itself needs network access the sandbox doesn't allow.

1. Write a minimal, reliable repro first and confirm via shell exec that it fails on the bad commit and passes on a commit that predates the regression before starting bisect.
2. Start the bisect: `git bisect start`, `git bisect bad <bad-commit-or-HEAD>`, `git bisect good <known-good-commit-or-tag>`.
3. If the repro is scriptable, run `git bisect run <script>` — exit `0` on good, `1`-`127` (excluding `125`) on bad, `125` when a commit can't be tested (e.g. build failure unrelated to the bug), so it's skipped rather than mislabeled. This will invoke the script many times unattended; that's expected.
4. Otherwise step through manually: run the repro after each checkout and report `git bisect good`/`git bisect bad`.
5. Confirm the culprit with `git show <commit>` and by re-checking the repro flips exactly at that commit.
6. Run `git bisect reset` once done and confirm the working tree is back on the original branch before continuing.
7. If the regression reached production, report the culprit commit to the user and suggest running `incident-root-cause-analysis` next — this is the proximate trigger, not the systemic root cause.

## Common Mistakes

- Starting `git bisect run` on a repro that was never verified to actually discriminate good from bad.
- Picking a "good" commit that isn't actually good.
- Leaving the working tree at a detached HEAD after finishing because `git bisect reset` was skipped.
- Reporting the introducing commit as if it closes the investigation instead of flagging it as input to a full RCA.
- Writing a `git bisect run` script that doesn't use exit code `125` for untestable commits, so sandbox-only build failures get scored as pass/fail and skew the result.

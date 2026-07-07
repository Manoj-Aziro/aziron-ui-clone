---
name: bug-regression-root-cause-tracing
description: Use when a regression appeared and the introducing change needs to be found
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: aziron
---

# Bug Regression Root Cause Tracing (Aziron)

## Overview

Uses `git bisect` against a reliable repro to pin down exactly which commit introduced a regression, then confirms the culprit before handing it off — as the proximate trigger, not the finished root cause — to a full RCA if the regression reached production. `aziron skill install bug-regression-root-cause-tracing` already ran the `binary:git` precheck below before this skill was deployed.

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

1. Write a minimal, reliable repro first — a failing test or a small script that exits non-zero when the bug is present, zero when it isn't. Confirm it fails on the bad commit and passes on a commit you're confident predates the regression before starting bisect.
2. Start the bisect: `git bisect start`, `git bisect bad <bad-commit-or-HEAD>`, `git bisect good <known-good-commit-or-tag>`.
3. If the repro is scriptable, automate it: `git bisect run <script>`, exiting `0` on good, `1`-`127` (excluding `125`) on bad, and `125` when a commit can't be tested (e.g. build failure unrelated to the bug) so bisect skips it instead of mislabeling it.
4. Otherwise step through manually: run the repro after each checkout and report `git bisect good`/`git bisect bad` until the first bad commit is found.
5. Confirm the culprit with `git show <commit>` and by re-checking the repro flips exactly at that commit before trusting the result.
6. Run `git bisect reset` once done.
7. If the regression reached production, hand the culprit commit off to `incident-root-cause-analysis` — it's the proximate trigger, not the finished RCA.

## Common Mistakes

- Starting `git bisect` before confirming the repro is deterministic — a flaky test burns through the range and blames an innocent commit.
- Picking a "good" commit that isn't actually good — bisect reports a false culprit or errors out.
- Forgetting `git bisect reset`, leaving the repo at a detached HEAD.
- Treating the introducing commit as the finished RCA instead of its proximate trigger.
- Using `git bisect run` with a script that conflates "bug reproduced" with "commit doesn't build" instead of using exit code `125` for the latter.

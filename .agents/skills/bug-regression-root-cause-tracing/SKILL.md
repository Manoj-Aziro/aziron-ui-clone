---
name: bug-regression-root-cause-tracing
description: Use when a regression appeared and the introducing change needs to be found
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
---

# Bug Regression Root Cause Tracing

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

1. Write a minimal, reliable repro first — a failing test or a small script that exits non-zero when the bug is present and zero when it isn't. Confirm it actually fails on the current (bad) commit and passes on a commit you're confident predates the regression (the good commit) *before* starting bisect — a flaky or wrong repro makes every bisect result meaningless.
2. Start the bisect: `git bisect start`, `git bisect bad <bad-commit-or-HEAD>`, `git bisect good <known-good-commit-or-tag>`.
3. If the repro is scriptable, automate the whole search: `git bisect run <script>`, where `<script>` exits `0` on good, `1`-`127` (excluding `125`) on bad, and `125` for "can't test this commit" (e.g. it fails to build for unrelated reasons) — `git bisect` skips those automatically instead of mislabeling them.
4. If it isn't automatable, step through manually: after each commit `git bisect` checks out, run the repro by hand and report `git bisect good` or `git bisect bad` until it reports the first bad commit.
5. Confirm the culprit: read its diff (`git show <commit>`) and re-verify the repro flips from pass to fail exactly at that commit (compare `<commit>~1` against `<commit>`) before trusting the result — bisect is only as good as the good/bad boundary and repro it was given.
6. Run `git bisect reset` to return to the original HEAD once done.
7. If the regression reached production, hand the culprit commit — its diff, author, and date — plus the repro off to `incident-root-cause-analysis`. The introducing commit is the proximate trigger; the RCA still needs to answer why it merged without catching this.

## Common Mistakes

- Starting `git bisect` before confirming the repro is deterministic — a flaky test burns through the whole range and blames an innocent commit.
- Picking a "good" commit that isn't actually good (the regression predates it) — bisect reports a false culprit or errors out entirely.
- Forgetting `git bisect reset`, leaving the repo checked out at a detached HEAD from the middle of the bisect range.
- Treating the introducing commit as the finished RCA — it identifies *what* broke it, not *why* the process let it through; that's a separate root-cause pass.
- Using `git bisect run` with a script that doesn't distinguish "bug reproduced" (exit 1) from "this commit doesn't build" (exit 125) — untestable commits get wrongly marked and skew the result.

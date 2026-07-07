---
name: bug-regression-root-cause-tracing
description: Use when a regression appeared and the introducing change needs to be found
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: claude
---

# Bug Regression Root Cause Tracing (Claude Code)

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

Use Write/Edit to create the repro test/script, then the Bash tool for every `git bisect` step.

1. Write a minimal, reliable repro first (a failing test or a script exiting non-zero on the bug). Run it via Bash against the bad commit and against a commit you're confident predates the regression to confirm it actually discriminates — don't start bisect on a repro you haven't verified both ways.
2. Start the bisect: `git bisect start`, `git bisect bad <bad-commit-or-HEAD>`, `git bisect good <known-good-commit-or-tag>`.
3. If the repro is scriptable, prefer `git bisect run <script>` over manual stepping — it runs the repro against each candidate commit automatically. Have the script exit `0` on good, `1`-`127` (excluding `125`) on bad, and `125` when a commit can't be tested (e.g. build failure) so bisect skips it. This runs the repo's build/test tooling many times unattended, which is expected and fine for a local, reversible operation like this.
4. If it isn't automatable, drive it step by step via Bash: run the repro after each checkout `git bisect` performs and report `git bisect good`/`git bisect bad`.
5. Confirm the culprit: `git show <commit>` and re-verify the repro flips exactly at that commit before reporting it as the answer.
6. Run `git bisect reset` once done, and confirm via `git status`/`git branch --show-current` that the working tree is back on the original branch before continuing.
7. If the regression reached production, report the culprit commit (hash, author, date, and a one-line diff summary) to the user and suggest running `incident-root-cause-analysis` next — this identifies the proximate trigger, not the systemic root cause.

## Common Mistakes

- Starting `git bisect run` on a repro that was never verified to actually fail on the bad commit — it will happily "find" a wrong answer just as confidently as a right one.
- Picking a "good" commit that isn't actually good.
- Leaving the repo at a detached HEAD after finishing because `git bisect reset` was skipped.
- Reporting the introducing commit as if it closes the investigation, instead of flagging it as input to a full RCA.
- Writing a `git bisect run` script that doesn't use exit code `125` for untestable commits, so build failures get scored as pass/fail and skew the result.

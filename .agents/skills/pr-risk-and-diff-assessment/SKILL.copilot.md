---
name: pr-risk-and-diff-assessment
description: Use when a PR's blast radius or risk needs scoring before merge, e.g. touching critical paths
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: copilot
---

# PR Risk & Diff Assessment (GitHub Copilot)

## Overview

Scores a pull request's merge risk from its actual `git diff` — files touched, whether any of them sit on a critical-path allowlist, whether tests were added alongside source changes — and produces a numeric score/label plus the specific files that drove it, so reviewers can prioritize scrutiny instead of guessing at blast radius from the PR title. This skill is read-only analysis — it does not edit source or test files.

## When to Use

- A PR touches many files or a large diff and it's unclear how much scrutiny it actually needs.
- The PR touches paths the team considers sensitive (auth, payments, migrations, CI/infra) and that needs to be surfaced explicitly, not discovered mid-review.
- Deciding how many reviewers or what level of manual testing a PR needs before merge.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to diff the PR against its base branch)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Run `git`/`gh` and the shared script below through the VS Code integrated terminal ("Run in Terminal") — never use file-editing tools to touch source or test files in this skill.

1. Make sure the PR's commits are present locally: `git fetch origin` (or `gh pr checkout <number>`), then identify the base ref, e.g. `origin/main`.
2. Run the shared scoring script: `python3 scripts/pr_risk_score.py <base_ref> > pr-risk-report.md`. It classifies each changed file as source/test, matches paths against a critical-path allowlist (`--critical-paths <file>` for a repo-specific list), and computes a 0-100 score from file count, diff volume, critical-path hits, and whether tests were touched alongside source. See `scripts/pr_risk_score.py` for the exact logic.
3. Open the generated `pr-risk-report.md`: score/label, critical-path files table, the "no tests touched" flag if present, full per-file list.
4. For every critical-path file flagged, open that file's diff (`git diff <base_ref>...HEAD -- <file>` in the terminal, or the editor's diff view) before treating it as reviewed.
5. Report a short summary to the user rather than deciding merge/no-merge unilaterally; if asked to post it to the PR, confirm the content first since posting is a visible, notifying action on someone else's PR.

## Common Mistakes

- Treating the numeric score as a merge gate instead of a prioritization signal to hand to the user.
- Passing the wrong base ref (e.g. `HEAD` instead of the PR's actual base) — every file reads as unchanged and the score comes back near zero.
- Skipping the manual review of flagged critical-path files because the script already produced a number.
- Drifting into editing source or test files based on what the report shows — that's out of scope for this skill.
- Posting the risk summary to the real PR without the user's confirmation.

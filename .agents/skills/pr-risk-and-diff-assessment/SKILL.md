---
name: pr-risk-and-diff-assessment
description: Use when a PR's blast radius or risk needs scoring before merge, e.g. touching critical paths
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
---

# PR Risk & Diff Assessment

## Overview

Scores a pull request's merge risk from its actual `git diff` — files touched, whether any of them sit on a critical-path allowlist, whether tests were added alongside source changes — and produces a numeric score/label plus the specific files that drove it, so reviewers can prioritize scrutiny instead of guessing at blast radius from the PR title.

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

Everything here runs on the local `git diff` between the PR's head and its base ref — `git` is the only hard requirement. `gh` is optional and only used, if present, as a convenient way to check out a PR by number (`gh pr checkout <number>`) before diffing it.

## Workflow

1. Make sure the PR's commits are present locally: `git fetch origin` (or `gh pr checkout <number>` if using the GitHub CLI), then identify the base ref, e.g. `origin/main`.
2. Run the shared scoring script: `python3 scripts/pr_risk_score.py <base_ref> > pr-risk-report.md`. It runs `git diff --numstat` between `<base_ref>` and `HEAD` (override the head with `--head <ref>`), classifies each file as source/test, matches paths against a critical-path allowlist (`--critical-paths <file>` for a repo-specific list; falls back to a generic built-in list of auth/payments/migrations/CI-style globs), and computes a 0-100 score from file count, diff volume, critical-path hits, and whether tests were touched alongside source. See `scripts/pr_risk_score.py` for the exact weighting and rationale in comments.
3. Review the generated `pr-risk-report.md`: the score/label at the top, the critical-path files table, the "no tests touched" flag if present, and the full per-file list.
4. For every critical-path file the script flagged, read the actual diff for that file (`git diff <base_ref>...HEAD -- <file>`) before deciding anything — the script is a heuristic prioritization signal, not a verdict.
5. Attach the score, label, and the top risk factors to the PR review (a `gh pr comment` or in the review body) so the reasoning is visible to other reviewers, not just to whoever ran the script.

## Common Mistakes

- Treating the numeric score as a merge gate instead of a prioritization signal — a "Low" score means "review normally," not "skip review."
- Passing the wrong base ref (e.g. diffing against `HEAD` instead of the PR's actual base) — every file reads as unchanged and the score comes back near zero.
- Never customizing `--critical-paths` for the repo — the built-in default list is generic (auth/payments/migrations/CI) and will under- or over-flag depending on the codebase's actual sensitive areas.
- Ignoring the "no tests touched" flag because the diff "looked simple."
- Re-running the script after amending commits without regenerating `pr-risk-report.md`, so reviewers look at a stale score.

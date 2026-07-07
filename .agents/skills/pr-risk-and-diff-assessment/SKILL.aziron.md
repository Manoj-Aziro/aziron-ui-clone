---
name: pr-risk-and-diff-assessment
description: Use when a PR's blast radius or risk needs scoring before merge, e.g. touching critical paths
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: aziron
---

# PR Risk & Diff Assessment (Aziron)

## Overview

Scores a pull request's merge risk from its actual `git diff` — files touched, whether any of them sit on a critical-path allowlist, whether tests were added alongside source changes — and produces a numeric score/label plus the specific files that drove it, so reviewers can prioritize scrutiny instead of guessing at blast radius from the PR title. `aziron skill install pr-risk-and-diff-assessment` already ran the `binary:git` precheck below before this skill was deployed.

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

`git` is the only hard requirement; everything runs against the local diff between the PR's head and base ref.

## Workflow

1. Make sure the PR's commits are present locally: `git fetch origin` (or `gh pr checkout <number>` if the GitHub CLI is installed), then identify the base ref, e.g. `origin/main`.
2. Run the shared scoring script: `python3 scripts/pr_risk_score.py <base_ref> > pr-risk-report.md`. It classifies each changed file as source/test, matches paths against a critical-path allowlist (pass `--critical-paths <file>` for a repo-specific list — worth setting up once per repo and reusing), and computes a 0-100 score from file count, diff volume, critical-path hits, and whether tests were touched alongside source. See `scripts/pr_risk_score.py` for the exact weighting.
3. Review the generated `pr-risk-report.md`: score/label, critical-path files table, the "no tests touched" flag if present, full per-file list.
4. For every critical-path file flagged, read its actual diff (`git diff <base_ref>...HEAD -- <file>`) before deciding anything — this is a prioritization signal, not a verdict.
5. Attach the score, label, and top risk factors to the PR review so the reasoning is visible to other reviewers.

## Common Mistakes

- Treating the numeric score as a merge gate instead of a prioritization signal.
- Passing the wrong base ref (e.g. `HEAD` instead of the PR's actual base) — every file reads as unchanged and the score comes back near zero.
- Never setting up a repo-specific `--critical-paths` file — the built-in default list is generic and will under- or over-flag depending on the codebase.
- Ignoring the "no tests touched" flag because the diff "looked simple."
- Re-running the script after amending commits without regenerating `pr-risk-report.md`.

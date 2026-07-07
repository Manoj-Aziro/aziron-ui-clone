---
name: pr-risk-and-diff-assessment
description: Use when a PR's blast radius or risk needs scoring before merge, e.g. touching critical paths
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: codex
---

# PR Risk & Diff Assessment (Codex CLI)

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

Run `git` and the shared script below through Codex's sandboxed shell exec tool — never use `apply_patch` to touch source or test files in this skill. `git diff`/`git fetch` against a local clone work fine sandboxed; `gh pr checkout` needs network access and may need to run outside the sandbox if network is restricted.

1. Make sure the PR's commits are present locally: `git fetch origin` (or `gh pr checkout <number>` if network access is available), then identify the base ref, e.g. `origin/main`.
2. Run the shared scoring script: `python3 scripts/pr_risk_score.py <base_ref> > pr-risk-report.md`. It classifies each changed file as source/test, matches paths against a critical-path allowlist (`--critical-paths <file>` for a repo-specific list), and computes a 0-100 score from file count, diff volume, critical-path hits, and whether tests were touched alongside source. See `scripts/pr_risk_score.py` for the exact logic.
3. Read the generated `pr-risk-report.md` back: score/label, critical-path files table, the "no tests touched" flag if present, full per-file list.
4. For every critical-path file flagged, inspect its actual diff (`git diff <base_ref>...HEAD -- <file>`) before treating it as reviewed.
5. Report a short summary to the user rather than deciding merge/no-merge unilaterally; if asked to post it to the PR (`gh pr comment`), confirm the content first and be aware that command may need network access outside the sandbox.

## Common Mistakes

- Treating the numeric score as a merge gate instead of a prioritization signal to hand to the user.
- Passing the wrong base ref (e.g. `HEAD` instead of the PR's actual base) — every file reads as unchanged and the score comes back near zero.
- Retrying `gh` commands repeatedly inside a network-restricted sandbox instead of escalating to the user.
- Drifting into editing source or test files based on what the report shows — that's out of scope for this skill.
- Posting the risk summary to the real PR without the user's confirmation.

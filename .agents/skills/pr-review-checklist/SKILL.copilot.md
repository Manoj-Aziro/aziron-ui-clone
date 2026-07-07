---
name: pr-review-checklist
description: Use when reviewing a pull request for code quality, security, and style before approval
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: copilot
---

# PR Review Checklist (GitHub Copilot)

## Overview

Works through a pull request's actual diff against a repeatable checklist — tests, debug leftovers, naming/consistency, security-sensitive changes — and turns findings into actionable inline review comments instead of a single vague approval or rejection.

## When to Use

- A PR is opened or updated and needs review before merge.
- A reviewer wants a repeatable checklist instead of an ad hoc skim of the diff.
- Security-sensitive code (auth, input handling, secrets, dependencies) is touched and needs explicit sign-off before approval.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to inspect commits and diffs locally)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "gh-cli",
      "label": "GitHub CLI (gh) installed and authenticated",
      "check": {"kind": "binary", "value": "gh"},
      "severity": "warn",
      "install": "https://cli.github.com/",
      "docs": "https://cli.github.com/manual/gh_pr_review",
      "setup": [
        {"id": "gh-auth", "label": "Authenticate gh", "kind": "command", "argv": ["gh", "auth", "login"]}
      ]
    }
  ]
}
```

## Workflow

Run `git`/`gh` commands through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user before execution.

1. Fetch the PR's real content: `gh pr view <number> --json title,body,author,baseRefName,headRefName,files` and `gh pr diff <number>`. Without `gh`, use `git fetch origin pull/<number>/head:pr-<number> && git diff origin/<base>...pr-<number>`.
2. Work through the diff against the checklist: tests included for new/changed behavior, no leftover debug code or stray `TODO`/`FIXME` added by this PR, naming/style consistent with surrounding code, error handling that doesn't silently swallow failures.
3. Flag security-sensitive changes explicitly: auth/authz, input validation, secrets/credentials, new dependencies, payment/PII code paths.
4. Check the PR description/linked issue against what the diff actually does; note scope creep or missing context.
5. Draft the findings as specific, line-referenced comments and show them to the user before submitting — posting `gh pr review --comment`/`--request-changes`/`--approve` notifies the author and other reviewers, so get confirmation on both content and verdict first unless told to post autonomously.
6. Once confirmed, submit via the terminal: `--comment` for non-blocking notes, `--request-changes` for blocking issues, `--approve` only once nothing blocking remains.

## Common Mistakes

- Posting a review verdict straight to the real PR without confirming the findings with the user first.
- Approving based on the PR description alone without reading the actual diff.
- Leaving only a single summary comment instead of comments tied to specific lines.
- Skipping the security pass on "small" PRs — a one-line change to an auth check is exactly the kind of small diff that hides a real vulnerability.
- Approving with unresolved `TODO`/`FIXME` markers or debug logging still present in the diff.

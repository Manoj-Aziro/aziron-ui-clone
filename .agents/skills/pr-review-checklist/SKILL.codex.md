---
name: pr-review-checklist
description: Use when reviewing a pull request for code quality, security, and style before approval
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: codex
---

# PR Review Checklist (Codex CLI)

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

Run `git`/`gh` commands through Codex's sandboxed shell exec tool. `gh` needs network access to reach GitHub's API — if calls fail inside a network-restricted sandbox, tell the user the exact command to run outside the sandbox rather than retrying blindly.

1. Fetch the PR's real content: `gh pr view <number> --json title,body,author,baseRefName,headRefName,files` and `gh pr diff <number>`. Without `gh`, use `git fetch origin pull/<number>/head:pr-<number> && git diff origin/<base>...pr-<number>`.
2. Work through the diff against the checklist: tests included for new/changed behavior, no leftover debug code or stray `TODO`/`FIXME` added by this PR, naming/style consistent with surrounding code, error handling that doesn't silently swallow failures.
3. Flag security-sensitive changes explicitly: auth/authz, input validation, secrets/credentials, new dependencies, payment/PII code paths.
4. Check the PR description/linked issue against what the diff actually does; note scope creep or missing context.
5. Draft the findings as specific, line-referenced comments and report them to the user before submitting anything — posting `gh pr review --comment`/`--request-changes`/`--approve` is a real, notifying side effect on someone else's PR, not a local sandboxed change, so get explicit confirmation on content and verdict first.
6. Once confirmed, submit: `--comment` for non-blocking notes, `--request-changes` for blocking issues, `--approve` only once nothing blocking remains.

## Common Mistakes

- Retrying failed `gh` calls repeatedly instead of recognizing a sandboxed network restriction and escalating to the user.
- Posting a review verdict straight to the real PR without confirming the findings with the user first.
- Approving based on the PR description alone without reading the actual diff.
- Leaving only a single summary comment instead of comments tied to specific lines.
- Approving with unresolved `TODO`/`FIXME` markers or debug logging still present in the diff.
